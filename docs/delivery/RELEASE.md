# Integração e produção

Como uma mudança sai de um PR e chega a produção. As regras que decidem estão em código com testes (`scripts/aponta_release.py`) e nas proteções do repositório; este documento explica e não substitui nenhuma delas. Não há staging: o que protege a produção é o CI (incluindo E2E), a revisão do QA, a fila de merge, a aprovação do deploy e o smoke depois da troca.

## Fluxo

```mermaid
flowchart TD
  A[Agentes em checkouts isolados] -->|PR| B[CI do PR: typecheck, testes, build, E2E]
  B --> D[Revisão do QA no SHA exato]
  D -->|dm_entrega enfileira| E[Fila de merge: main + PR, CI de novo]
  E -->|combinação falhou| A
  E -->|squash| F[main]
  F --> G[CI do push: só repete a suíte se a fila não aprovou este commit]
  G --> H[CD: ponta da main com CI verde]
  H --> J[Build das imagens do commit, uma vez]
  J --> K[Produção sobe as imagens]
  K --> L[Smoke: saúde e commit no ar]
  L -->|falhou| A
  L -.->|rollback explícito| K
  FF[Feature flags: quem vê a funcionalidade] -.-> K
```

Feature flag não é uma etapa: é um controle da funcionalidade, lido em tempo de execução.

## Integração de agentes em paralelo

- Cada PR roda o CI sozinho e em paralelo com os outros (`concurrency` por PR; um push novo cancela só o run anterior do mesmo PR).
- Dois PRs verdes isolados não provam que a combinação funciona. Quem prova é a **fila de merge nativa** (regra `main`, ruleset 26762558): monta um commit candidato com a `main` atual mais o PR, roda `Typecheck, unit tests, build` e `E2E (Playwright, full stack)` nele e só então integra.
- A fila integra um PR por vez (`max_entries_to_merge: 1`, `ALLGREEN`), então cada candidato já contém o que entrou antes.
- Os nomes dos checks são os nomes dos jobs e não mudam com o evento. No PR e na fila, nenhum job obrigatório tem `continue-on-error` nem condição que o pule; check ausente, cancelado ou pendente não libera a fila.
- No push da `main`, o CI pula a suíte quando a fila já aprovou o mesmo commit (#655, `scripts/gate/run-da-fila.mjs`); o log do job `A fila já aprovou este commit?` diz qual run foi usado. Merge direto, API fora do ar, lockfile sem cache na `main` ou reexecução manual ("Re-run all jobs") rodam tudo.
- Atualizar a branch com a `main` não é exigido (`strict` desligado): a fila testa a combinação.

## Artefato

`docker-compose.yml` nomeia as imagens pelo commit: `aponta-api:<sha>`, `aponta-web:<sha>`, `aponta-storybook:<sha>`. O deploy constrói uma vez, a partir da árvore exportada do commit (`git archive`), e produção sobe com `--no-build` essas imagens. O identificador de cada imagem fica no registro do commit.

- A API devolve o commit em `GET /api/version`; o front, em `/version.json`. O smoke compara os dois com o commit esperado.
- O bundle do front embute `VITE_API_URL` (`/api`, mesma origem, com proxy do nginx).
- Segredos e configuração ficam fora da imagem, em arquivos de ambiente no servidor: `.env.prod` e `.env`.
- Limite: as imagens existem só na VPS. Não há registro externo; o identificador é o da imagem local, não um digest de registro.

## Produção

`aponta_release.py deploy --sha <commit>` (chamado pelo `CD (Produção)`, dentro do environment `production`):

1. exporta a árvore do commit e recusa se o commit for mais antigo que o no ar, ou se não contiver o que está no ar (só `--rollback` volta, e apenas para um ancestral);
2. constrói as imagens do commit, se ainda não existirem;
3. sobe a produção com `up --wait --no-build`;
4. roda o smoke (página do front, saúde da API, commit da API e do front) e grava o resultado em `~/deploy/aponta/records/<sha>.json`.

Em produção o smoke só lê; não faz login nem cria dado. O workflow publica sempre a ponta da `main` com CI verde, e não o commit do CI que acabou de terminar; nenhum run em andamento é cancelado, para não interromper uma migração. Há trava no host (`~/deploy/aponta/locks/production.lock`): um deploy por vez.

Terminado o deploy com o smoke verde, o job `close-issues` do mesmo workflow roda `scripts/close_delivered_issues.py` com o commit publicado: fecha as issues da linha `Entrega: #N` dos PRs integrados que estão no histórico desse commit (com comentário de PR, commit e run) e fecha a SPEC pai quando a última sub-issue fecha. Se o deploy falha ou é recusado, nada fecha. Rollback não reabre issue.

Quando o CD termina, com sucesso ou falha, o job `notify` comenta no card do Multica de cada entrega do intervalo publicado (do commit em produção antes do run até a ponta), mencionando o `dm_lider`, com commit, PR, run e, no sucesso, o que `/api/version` e `/version.json` devolvem. A entrega é o `DMTE-N` do título do PR (ou do nome da branch), e o card é a issue do Multica com esse identificador. O aviso nunca muda o resultado do deploy.

Sem staging e sem aprovação manual, o **primeiro** deploy de cada mudança acontece em produção, sozinho, depois da fila. O que segura o risco: o QA no SHA exato, o CI e a fila validando a combinação, o smoke que confere o commit no ar, o rollback rápido (`deploy --rollback`) e a funcionalidade com efeito externo novo entrando atrás de feature flag desligada.

## Recuperação

- **Aplicativo**: `python3 ~/deploy/aponta/releases/<sha-atual>/scripts/aponta_release.py deploy --sha <sha-anterior> --rollback`. O alvo precisa ser ancestral do commit no ar; se as imagens ainda existem no servidor não há build, senão elas são reconstruídas da árvore do commit.
- **Banco**: rollback de código não desfaz migração. Migrações seguem expandir e contrair: a versão anterior do código precisa funcionar com o schema novo. Para desfazer dado, o caminho é o backup (`scripts/backup.sh`, dump diário com sete dias de retenção), decidido pelo usuário.
- **Efeitos externos**: e-mail enviado não volta.

## Migração que falha

Uma migração que falha no `prisma migrate deploy` (por exemplo, `lock_timeout` estourado em `ALTER TABLE "Ticket"`) fica marcada como falha em `_prisma_migrations`. O deploy seguinte recusa com P3009 até alguém resolver; o CD não faz isso e repetir o CD sozinho não adianta. A API anterior continua no ar (o serviço `migrate` roda antes do `api`), então não há queda, mas as entregas seguintes ficam travadas.

1. **Reconhecer**: o `CD (Produção)` falha no serviço `migrate`; o log mostra o erro da migração (ex.: `canceling statement due to lock timeout`) ou, nos deploys seguintes, P3009.
2. **Confirmar o estado** (usuário, no servidor): em `_prisma_migrations`, a linha da migração tem `finished_at` nulo e `rolled_back_at` nulo; e a coluna/objeto da migração NÃO existe (ex.: `d "Ticket"` sem `descriptionText`). Se a coluna existe, a migração aplicou parcialmente: pare e decida com o usuário antes de qualquer comando.
3. **Marcar como revertida** (usuário, no servidor; agentes não executam): `prisma migrate resolve --rolled-back <nome-da-migração>`, por exemplo `20261122120000_ticket_description_text`, pelo serviço `migrate` ou pelo comando equivalente do `docker-compose.yml`.
4. **Reentregar**: depois do `resolve`, re-executar o run falho do `CD (Produção)` ou aguardar o próximo deploy da `main`. Um push novo na `main` antes do `resolve` também falha com P3009. A migração roda de novo; se o `lock_timeout` voltar a estourar, repetir fora do pico ou depois de a transação longa terminar.

## Feature flags

Registro em `apps/api/src/feature-flags/feature-flags.ts`: chave, descrição, responsável, valor padrão e data de remoção. O valor por ambiente vem de `FEATURE_<CHAVE>` no arquivo de ambiente; `GET /api/feature-flags` devolve os valores e `useFeatureFlag` os lê no front, desligado por padrão em caso de dúvida. O teste do registro falha no CI quando uma flag passa da data de remoção.

## Isolamento

- **CI**: cada job roda numa máquina do GitHub, com o Postgres do próprio job. Nada é compartilhado entre execuções.
- **Agentes na VPS**: `scripts/e2e_isolated.sh` sobe um Postgres descartável e portas livres por execução e remove só os containers com o rótulo daquela execução. Agentes nunca rodam Docker contra a produção.

## Segurança dos workflows

- Actions fixadas pelo SHA do commit.
- `ci.yml` tem `contents: read` e não recebe secret; o checkout não persiste credencial. PR de fork roda sem secret.
- Não há `pull_request_target`. O deploy roda em `workflow_run`, só para CI de `push` na `main` com sucesso, e é o único workflow com os secrets `DEPLOY_*`.
- O deploy não executa código de PR: a árvore vem do commit da `main`, já revisado e validado na fila.

## Pendências

1. **Sem aprovação manual antes de produção**: o environment `production` não tem revisores, e o deploy sobe sozinho quando o CI da `main` passa. Para voltar a exigir aprovação: Settings → Environments → `production` → Required reviewers.
2. **Primeiro deploy pelo fluxo novo**: acompanhe o run.
3. **Não coberto**: imagens fora do servidor (registro), deploy sem nenhuma indisponibilidade na troca e bot de atualização de dependências.
