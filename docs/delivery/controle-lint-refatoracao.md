# Controle: lint, hook e gate de CI medidos, com refatoração dos arquivos grandes

SPEC: #598. Sub-issues: #599 (fase 0), #600 (1), #601 (2), #602 a #605 (3a a 3d), #620 (checkpoint da fase 3), #606 (4).
Este arquivo é a fonte de verdade do que foi medido, do que deu certo e do que deu errado. Todo PR da série o atualiza no mesmo commit das mudanças. Valor sem comando e data não vale.

## 1. Orçamento e critérios de parada

| Limite | Valor | Como medir |
|---|---|---|
| Job obrigatório `Typecheck, unit tests, build` | no máximo baseline +30 s | mediana de 5 execuções ou mais, `gh run list` |
| Passo de lint no CI | no máximo 30 s | duração do passo em `gh run view <id>` |
| Hook do Claude por edição | p95 até 3 s | `.claude/hook-timing.jsonl` (local, ignorado pelo Git) |
| Falhas de CI por lint/prettier na main | 0 | `gh run list` + causa de cada falha |
| Cobertura | nunca abaixo dos limites de `apps/api/jest.config.cts` e `apps/web/vite.config.mts` | `nx test <projeto> --coverage` |

Reverter o passo ou rebaixar a regra para aviso, sem discussão, quando:
- o job passar do limite em 2 execuções seguidas;
- houver falha de CI na main causada por lint ou prettier;
- o p95 do hook passar de 3 s numa semana;
- a fila de merge travar por check ausente;
- uma refatoração reduzir a cobertura ou alterar teste para passar;
- uma entrega tiver a segunda devolução (vai para `blocked`, não para uma terceira volta).

Atenção ao ruído: no baseline abaixo a duração do CI varia de 199 a 343 s, bem mais que o limite de +30 s. Por isso o limite do job se compara por mediana de várias execuções, e o gate real é a duração do próprio passo de lint, que se mede direto.

## 2. Baseline (2026-11-29, `main` em a2a0bb45)

### Código (`python scripts/medir_qualidade.py .`)

| Medida | Valor |
|---|---|
| Arquivos de produção `.ts/.tsx` em `apps/` (sem spec, test, stories) | 501 |
| Arquivos acima de 500 linhas (contagem bruta, como `wc -l`) | 24 (lista no apêndice) |
| Diretivas `eslint-disable` em produção | 12 |
| Declarações genéricas (`const data`, `function handler`, `class *Manager`) | 13 |
| Arquivos com `utils` ou `helper` no nome | 2 |

Nota: a regra `max-lines` do ESLint vai ignorar linhas em branco e comentários, então a contagem do lint pode ser menor que a bruta. A fase 1 registra os dois números. Nomes `handle*`, `dados` e `processar` ainda não foram contados.

### CI (`gh run list --workflow=ci.yml --limit 30`, duração de cada execução)

| Medida | Valor |
|---|---|
| Execuções | 30 (28 sucesso, 1 falha, 1 cancelada) |
| Duração dos sucessos: média / mediana / p90 | 272 s / 264 s / 330 s |
| Mínimo / máximo | 199 s / 343 s |
| Média por evento: `pull_request` / `merge_group` / `push` | 254 s (10) / 289 s (9) / 277 s (9) |
| Passo dominante (um run de `push`, 46203196868) | testes unitários, cerca de 3m36 |

Limite do job derivado: mediana +30 s, ou seja, cerca de 294 s. A duração é a do workflow inteiro (os dois jobs em paralelo); o job de typecheck e testes costuma ser o mais longo.

### Máquina local (Windows, sem cache do Nx)

| Comando | Duração | Resultado |
|---|---|---|
| `nx run-many -t typecheck --projects=api,web,web-e2e` | 44 s | passou (ver incidente 1) |
| `nx run-many -t build --projects=api,web` | 33 s | passou |
| `nx run-many -t test --projects=api,web --skip-nx-cache` | 425 s | api: 4638 passaram; web: 2988 passaram e 1 falhou por tempo esgotado (ver incidente 2) |

A máquina local é mais lenta que o CI nos testes (425 s contra ~216 s). Servem como referência local, não como limite do CI.

### Arquivos do piloto (a reconfirmar com o executor de testes na fase 3)

| Arquivo | Linhas | Teste vizinho | Casos (contagem por `grep`, aproximada) |
|---|---|---|---|
| `apps/web/src/pages/MyAccountPage.tsx` | 527 | `MyAccountPage.test.tsx` (628 linhas) | 32 |
| `apps/api/src/users/users.service.ts` | 521 | `users.service.spec.ts` (570 linhas) | 24 |
| `apps/web/src/components/ds/EzEntityToolbar.tsx` | 513 | `EzEntityToolbar.test.tsx` (226 linhas) | 11 |
| `apps/api/src/tickets/tickets.service.ts` | 1554 | `tickets.service.spec.ts` (2791 linhas) | 130 (a exploração anterior contou 119; confirmar) |

Cobertura por arquivo antes da refatoração: ainda não medida; é a primeira tarefa da fase 3 de cada arquivo.

## 3. Registro por fase

| Fase | Issue | Status | Planejado | Medido | O que deu certo | O que deu errado (causa) |
|---|---|---|---|---|---|---|
| 0 Baseline e controle | #599 | PR #609 integrado na `main` em `dc304bcd` (2026-11-30); CD verde; #599 fechada | arquivo de controle, `medir_qualidade.py`, baseline | baseline acima | script com 7 testes (falharam por asserção antes), números batem com a exploração (501, 24, 13) | ver incidentes 1 e 2 (ambiente) |
| 1 ESLint local | #600 | PR #612 aberto; rebaseado sobre a `main` formatada (legado 28); CI verde em 203c8958; QA aprovou, na fila de decisão | `eslint.config.mjs` único, lista de legado, `nx lint` por projeto, sem CI | ver seção 3.1 | 10 testes das regras (5 falharam por asserção antes da config); `nx lint` inferido nos 4 projetos, 0 erros, 17 a 22 s a frio | o `nx show project` travou com o daemon do Nx (ver incidente 4); `id-denylist` como erro dava 707 ocorrências, rebaixado para aviso; a medição do Prettier derrubou a premissa da D3 (incidente 5) |
| 1b Prettier em massa | #607 | PR #608 integrado na `main` em `5a9de9da` (2026-11-30); CD verde; #607 fechada | formatar `apps/**/*.ts(x)` num PR só de formatação | ver seção 3.2 | `prettier --check` passa nos 863 arquivos; typecheck e build passam; api 4888 testes passando | o Prettier não converge em uma passada (17 arquivos): precisa de 2 `--write`; 4 arquivos passam de 500 linhas (incidente 6) |
| 2 Hook do Claude | #601 | PR #615 integrado na `main` em `fa563901` (2026-11-30); CD verde; #601 fechada. A semana de uso real fica como registro posterior (seção 3.4) | `.claude/settings.json` versionado, script Node, log de tempo, chave `APONTA_HOOKS=off`, p95 ≤ 3 s | p95 1845 ms em 42 execuções (seção 3.4) | 13 testes: 8 de 12 falharam por asserção contra o stub neutro (os 4 que passam são os de "não fazer nada") e o do limite de 10 linhas foi escrito antes da implementação; mutação derrubou 2 testes; ESLint e Prettier em paralelo | achado de desenho: um arquivo legado grande despejava centenas de avisos no contexto do agente; limitado a 10 linhas (D9) |
| 3 Piloto (3a a 3d) | #602 a #605 | 3a (`MyAccountPage`, #602) integrada pelo PR #616 em `ba3709b1` (2026-11-30); CD verde; #602 fechada; 3b (`users.service`, #603) integrada pelo PR #617 em `420259cc`; 3c (`EzEntityToolbar`, #604) integrada pelo PR #618 em `e2138835`; 3d (`tickets.service`, #605) integrada pelo PR #619 em `da822ecc`; CD verde; #602 a #605 fechadas. Checkpoint em #620 (seção 4.1) | 4 refatorações, uma entrega cada, testes inalterados | ver seção 4 | 4 arquivos abaixo de 500 linhas brutas; QA aprovou de primeira nas 4; de 15 min a 1 h 31 do PR aberto ao merge; nenhum comportamento mudou em produção | o corte "só o que não tem estado" não serve para service feito de métodos longos (3d); 2 testes dependiam da forma do código (caminho do arquivo e método privado) e um deles exigiu desvio declarado do AC-06; a tabela do piloto tinha números anteriores à formatação |
| 4 Gate no CI | #606 | em PR (seção 3.5) | um passo no job `Typecheck, unit tests, build`: ESLint com catraca por regra e `prettier --check` nos alterados | ver seção 3.5 | | |

### 3.1 Fase 1: medições do ESLint (2026-11-29)

Config: só as 4 regras do CLAUDE.md, sem regras que precisam de tipos. Escopo: `apps/**/*.ts(x)` sem spec, test, stories, `.d.ts` e `__mocks__`.

| Regra | Nível | Limite | Avisos (pré-formatação, 2026-11-29) | Arquivos |
|---|---|---|---|---|
| `id-denylist` (`data`, `handler`, `manager`, `utils`, `helper`) | aviso | n/a | 707 (699 são `data`, 6 `handler`, 2 `manager`) | 104 |
| `complexity` | aviso | 20 | 66 | 51 |
| `max-lines-per-function` | aviso | 150 (sem brancos/comentários) | 62 | 55 |
| `max-lines` | erro; aviso nos 24 do legado | 500 (sem brancos/comentários) | 21 | 21 |
| Total | | | 856 (0 erros) | |

Valores pós-formatação (2026-11-30, `eslint apps -f json`, 502 arquivos): `id-denylist` 707, `max-lines-per-function` 83, `complexity` 66, `max-lines` 27; total 883 avisos e 0 erros. A tabela acima é de antes da formatação; o 883 é o que vale para a catraca.

O total de 856 avisos era o valor inicial da catraca da fase 4 (por projeto: api 272, web 560, web-e2e 19, mcp 5). O mecanismo da catraca é da fase 4; aqui só se registra o número.

Calibragem dos limites (avisos por limite): `max-lines-per-function` 80/100/150/200/300 dá 136/105/62/32/22; `complexity` 10/15/20/25/30 dá 171/93/66/51/42. Escolhidos 150 e 20: função com mais de 150 linhas de código ou complexidade acima de 20 é grande sem discussão. Apertar depois, conforme a catraca cair.

Dos 24 arquivos acima de 500 linhas brutas, 21 passam do limite pela contagem do lint (sem brancos e comentários) e 3 ficam abaixo dele; os 24 continuam na lista de legado.

Depois do rebase sobre a `main` formatada (#608, `5a9de9da`), o ESLint apontou 4 arquivos novos acima do limite: `contracts.service.ts`, `permission-catalog.ts`, `ReportsPage.tsx` e `TicketDetailPage.tsx`. A formatação quebrou linhas e empurrou esses arquivos para cima de 500 linhas de código. Entraram na lista de legado (24 -> 28), como única exceção, registrada no cabeçalho de `eslint.legacy-grandes.mjs`. Verificado em 2026-11-30: `node --test scripts/test_eslint_regras.mjs` 10/10 e `eslint apps --quiet` sem erro.

Tempos:

| Medida | Valor | Limite |
|---|---|---|
| `nx run-many -t lint` a frio (`--skip-nx-cache`), 4 projetos | 17 s e 22 s | passo ≤ 30 s |
| `nx run-many -t lint` com cache do Nx | 7 s (quase tudo é partida do Nx) | |
| `eslint` em 1 arquivo (`tickets.service.ts` 1554 linhas / `MyAccountPage.tsx` 527) | 1,6 a 1,8 s / 1,4 a 1,7 s | |
| `prettier --check` em 1 arquivo | 0,6 a 0,9 s / 0,4 a 0,5 s | |

Atenção para a fase 2: eslint + prettier em sequência por edição somam 2,0 a 2,7 s, perto do limite de 3 s do hook. O hook deve rodar os dois em paralelo (cerca de 1,8 s) e medir o p95 real.

### 3.2 Fase 1b: efeito da formatação (2026-11-29, base a2a0bb45)

Comando: `prettier --write "apps/**/*.{ts,tsx}"` duas vezes, e `--check` no fim (passa). O PR contém só isso.

| Medida | Antes | Depois |
|---|---|---|
| Arquivos divergentes do Prettier (`apps/**/*.ts(x)`) | 863 | 0 |
| Arquivos alterados pelo commit | | 863 |
| Linhas inseridas / removidas | | 64.655 / 20.679 (saldo +43.976) |
| Arquivos de produção acima de 500 linhas brutas | 24 | 29 |
| Arquivos acima de 500 linhas de código (contagem do lint) | 21 (todos no legado) | 27, dos quais 4 NÃO estão no legado e viram erro de `max-lines` |
| Avisos `max-lines-per-function` (150) | 62 | 83 |
| Avisos `complexity` (20) e `id-denylist` | 66 e 707 | 66 e 707 (iguais) |
| Typecheck, build | passam | passam |
| Testes api | 4638 (em 404b19a2, sem as últimas 5 mudanças da `main`) | 4888 passando, 0 falhas (em a2a0bb45 + formatação; sem medição de a2a0bb45 puro) |
| Testes web | 2988 passam e 1 falha | 2988 passam e 1 falha (a mesma, `SetPasswordPage AC-19`) |

Os 4 arquivos que passam de 500 linhas de código por causa da formatação: `apps/api/src/contracts/contracts.service.ts` (541), `apps/api/src/permission-groups/permission-catalog.ts` (702), `apps/web/src/pages/ReportsPage.tsx` (512) e `apps/web/src/pages/TicketDetailPage.tsx` (507). Por critério da SPEC e da issue #607, eles entram na lista de legado com esta justificativa (exceção causada pela formatação, não por código novo), e a lista passa de 24 para 28. Isso deve ser feito rebaseando a branch da fase 1 sobre a `main` com a formatação e regenerando `eslint.legacy-grandes.mjs`.

Ordem de merge: #607 primeiro; depois #599 e #600, rebaseados sobre ela (as duas não tocam `apps/**`, então não há conflito esperado).

### 3.3 CI dos PRs da série

| PR | SHA | Duração do workflow | Job `Typecheck, unit tests, build` | Job E2E | Resultado |
|---|---|---|---|---|---|
| #608 (formatação, 863 arquivos) | 393f499b | 204 s | 202 s | 202 s | sucesso |
| #609 (fase 0, só docs e script) | 11c0e159 | 348 s | 346 s | 153 s | sucesso |
| #612 (fase 1, ESLint local) | 5da36123 | 300 s | 297 s | 217 s | sucesso |
| #614 (`.git-blame-ignore-revs`, 1 arquivo) | ae24a76c | 236 s | n/d | n/d | sucesso |
| #615 (fase 2, hook) | af409efc | 416 s | 412 s | 215 s | sucesso |
| #615, candidato da fila (`merge_group`), mesmo conteúdo | c20969 + #615 | 259 s | n/d | n/d | sucesso |

O #609 não toca em CI nem em `apps/`; os 348 s são variação do CI (máximo do baseline 343 s), não efeito da mudança. O #608 ficou abaixo da mediana do baseline (264 s).

O #615 levou 412 s no job obrigatório (orçamento de cerca de 294 s; máximo da amostra anterior 358 s), sem tocar em `apps/`, CI nem dependências. O CI do candidato da fila, que roda o mesmo conteúdo de novo, levou 259 s: confirma variação do runner e não efeito do PR. O critério de parada do orçamento (+30 s em 2 execuções seguidas, mediana de 5 ou mais) só vale com o gate da fase 4; até lá fica o registro.

### 3.4 Fase 2: hook do Claude (2026-11-30)

Hook `PostToolUse` (`Edit|Write|MultiEdit`) em `.claude/settings.json`, que chama `scripts/hooks/pos-edicao.mjs`. A lógica fica em `scripts/` (versionada normalmente) e só o `settings.json` precisa de `git add -f`. Em `apps/**/*.ts(x)` roda ESLint (`lintText`) e `prettier --check` em paralelo no arquivo editado. Só `error` do ESLint bloqueia (saída 2, mensagem no stderr); aviso e formatação informam (`additionalContext`). Fora de escopo ou com `APONTA_HOOKS=off`, não faz nada.

Medição (processo completo com JSON no stdin, `node scripts/hooks/pos-edicao.mjs`, 20 arquivos de tamanhos variados mais o maior do repositório, 2 rodadas):

| Medida | Valor | Limite |
|---|---|---|
| execuções | 42 | |
| p50 | 1230 ms | |
| p95 | 1845 ms | ≤ 3000 ms |
| máximo | 1967 ms | |
| mínimo | 1143 ms | |

Prova de comportamento: `node --test scripts/test_hook_pos_edicao.mjs` 13/13. Mutação (`severity === 2` trocado por `3`) derrubou 2 testes. O teste do limite de 10 linhas foi escrito antes da implementação e falhou por asserção.

Pendente: a semana de uso real (p50/p95 do `.claude/hook-timing.jsonl`, falsos positivos, edições fora de escopo atribuídas ao hook). O critério de parada vale: p95 acima de 3 s numa semana rebaixa ou ajusta o hook. Não confirmado na documentação do Claude Code: o nome `MultiEdit` na lista de ferramentas, o schema de `tool_input` do `Edit` (validado aqui só com `file_path`) e se o bloco `env` do `settings.json` chega ao processo do hook; `APONTA_HOOKS=off` vale quando exportado no ambiente que lança o `claude`.

### 3.5 Fase 4: gate no CI (#606, 2026-11-30)

Passo `Lint com catraca e Prettier nos arquivos alterados (#606)` dentro do job `Typecheck, unit tests, build`, antes do typecheck. Não há job novo nem check novo, `continue-on-error` ou `if:` (D4). O passo roda três coisas:

1. `node --test scripts/test_gate_qualidade.mjs`, os testes do próprio gate.
2. `node scripts/gate/catraca-lint.mjs`: uma passada do ESLint sobre `apps/**/*.ts(x)` com o `eslint.config.mjs` (fonte única, AC-08). Reprova se houver qualquer erro ou se o número de avisos de alguma regra passar do que está em `scripts/gate/catraca-lint.json`. Quando uma regra fica abaixo da catraca, o passo aprova e só lembra o comando `node scripts/gate/catraca-lint.mjs --atualizar`. A primeira versão reprovava nesse caso. O QA do #622 devolveu por isso, com razão: o AC-04 manda falhar só por erro ou aumento, e a trava pararia a fila de merge quando dois PRs baixassem a catraca para o mesmo número, já que o JSON não conflita e o grupo fica abaixo dele sem que nenhum PR tenha errado. O mesmo aconteceria com uma atualização do ESLint que mudasse as contagens. Custo aceito: a folga não baixada pode ser gasta por outro PR até alguém rodar `--atualizar`. O `CLAUDE.md` pede para baixar no mesmo PR. O `--atualizar` nunca sobe um número: subir a catraca é edição à mão do JSON, revisada no PR. A conta é por regra, então cair numa regra não paga a subida em outra.
3. `node scripts/gate/prettier-alterados.mjs`: `prettier --check` só nos `.ts`/`.tsx` de `apps/` que o PR alterou (`git diff --diff-filter=ACMR <base>...HEAD`). A base é a do PR, o `base_sha` da fila de merge ou o `before` do push. Sem `--end-of-line auto`, ao contrário do hook: no CI o checkout é LF, então a conferência fica estrita. No Windows, rode o Prettier pelo hook ou com essa opção.

Por que um ESLint só, e não `nx lint` por projeto: a configuração é a mesma, e uma passada custa uns 5 s, contra 17 a 22 s dos 4 projetos pelo Nx a frio (3.1).

A catraca nasce verde, com os números do ESLint em 2026-11-30, `main` em `23c58494`, 521 arquivos, 0 erros, 877 avisos (`id-denylist` 704, `max-lines-per-function` 83, `complexity` 66, `max-lines` 24). Os 24 de `max-lines` são os 24 arquivos da lista de legado (`eslint.legacy-grandes.mjs`). Para sair da lista, um arquivo refatorado precisa baixar também a catraca.

| Medida | Valor | Limite |
|---|---|---|
| ESLint em `apps/` na máquina local (Windows), 3 execuções | 4,86 / 4,91 / 4,89 s | |
| `catraca-lint.mjs` completo, local | 6,0 s | |
| passo no CI, PR #622 (run 46557164269, SHA `06193703`) | 3 s no passo (`catraca-lint` disse 3,4 s; o `gh` arredonda para o segundo); 13/13 testes; Prettier: nenhum `.ts(x)` de `apps/` alterado | ≤ 30 s |
| job obrigatório nesse run | 281 s (uma execução; a comparação vale pela mediana depois do merge) | mediana ≤ 284 s |
| job obrigatório, baseline | mediana de 254 s em 7 pushes da `main` (217 a 334 s, de `c2096933` a `23c58494`) | mediana ≤ 284 s |

Prova de comportamento:
- `node --test scripts/test_gate_qualidade.mjs`: 15/15, depois da correção do QA. Os 2 testes de queda foram reescritos para "aprova e lembra" e entraram 2 novos (subida com queda em outra regra; sem queda, sem lembrete). Os 4 falharam por asserção contra a versão que reprovava antes de o código mudar.
- Os testes foram escritos antes, contra stubs neutros. 9 de 11 falharam por asserção na primeira rodada; os 2 que passavam são os de resultado neutro ("igual à catraca aprova" e "`.d.ts` fica de fora"). Os 2 do `--atualizar`, acrescentados depois, também falharam antes da implementação.
- Mutação, com script no scratchpad: 9 mutantes na primeira versão, todos mortos (severidade, limite de subida, aviso de queda, regra nova, `Math.min`, regra zerada, limiar de erro e as duas regex do escopo do Prettier). Depois da correção, 9 mutantes na catraca, todos mortos. Entre eles, o que volta a reprovar na queda e o que troca `<` por `<=` no lembrete.
- Queda de ponta a ponta: com a catraca de `id-denylist` posta em 710 por um momento, o script imprimiu o lembrete e saiu com código 0. O JSON foi restaurado.
- Provado depois, no PR #624 (#623, run 46564393568): o Prettier conferiu os 5 `.ts` alterados em `apps/` ("prettier-alterados: ok (5 arquivos)") e o passo inteiro levou 4 s. Registro original: não provado no CI: o caminho do Prettier com arquivos. Este PR não altera `.ts(x)` de `apps/`, então no CI esse passo só disse "nada a conferir". O primeiro PR que tocar `apps/` exercita esse caminho; o caminho com arquivos foi provado só na máquina local (abaixo).
- De ponta a ponta, com um arquivo de prova apagado depois: `export const data   = 1` em `apps/api/src/` levou a catraca a reprovar com "`id-denylist`: 705 avisos, catraca 704" e o Prettier a reprovar o arquivo. Os dois saíram com código 1.

## 4. Registro por refatoração

| Arquivo | Linhas antes | Linhas depois | Casos antes/depois | Cobertura antes/depois | Linhas +/- do PR | Rodadas de revisão | Tempo até merge | CI | Avisos de lint antes/depois | O que deu errado |
|---|---|---|---|---|---|---|---|---|---|---|
| MyAccountPage.tsx | 569 (527 antes da formatação do #608) | página 67; `ProfileTab` 153, `SecurityTab` 155, `ApiTokensTab` 231 (em `components/my-account/`) | 39 / 39 (32 + 2 + 5, testes inalterados) | instruções 96,5 / 96,52; ramos 91,11 / 91,11; funções 100 / 100; linhas 98,42 / 98,44 | +575 / −529 (6 arquivos) | 1 (QA aprovou de primeira) | 1 h 31 (aberto 14:43, integrado 16:14 UTC; inclui a espera pelo QA) | 260 s no job obrigatório (E2E 219 s) | 883 / 878 no repositório (`id-denylist` 707 → 704, `max-lines-per-function` 83 → 82, `max-lines` 27 → 26); 0 erros | ver nota abaixo |
| users.service.ts | 606 (521 antes da formatação do #608) | serviço 490; `users.types` 39, `users.list-query` 69, `users.mappers` 33, `users.write-errors` 31 (em `apps/api/src/users/`) | 523 / 523 (30 suítes de `users`, `auth` e afins, testes inalterados) | serviço sozinho 97,42 / 91,27 / 100 / 97,19 → 99,35 / 95,37 / 100 / 99,29; as linhas sem cobertura são as mesmas de antes, só mudaram de arquivo (ramos de chave estrangeira e registro inexistente em `writeUnique`) | +209 / −149 (7 arquivos) | 1 (QA aprovou de primeira; o PR não tem review formal no GitHub, a aprovação ficou no card) | 19 min (aberto 17:33, integrado 17:52 UTC; inclui a espera pelo QA) | 218 s no job obrigatório "Typecheck, unit tests, build" (E2E 239 s) | 878 / 877 no repositório (`max-lines` 26 → 25); 0 erros | ver nota abaixo |
| EzEntityToolbar.tsx | 549 (513 antes da formatação do #608) | componente 423; `EzEntityToolbarModeDropdown` 104, `EzEntityToolbarActionsDropdown` 46, `EzEntityToolbarRecordNavigation` 53 (em `components/ds/`) | 303 / 303 (6 arquivos de teste que exercitam a barra: 11 do componente e 292 das páginas, testes inalterados); suíte web inteira 2989 / 2989 | só os 4 arquivos do componente, sem `.stories`: instruções 82,35 / 84,62; ramos 94,05 / 94,05; funções 80,00 / 85,00. As linhas sem cobertura são as mesmas, só mudaram de arquivo (ramos Formulário e Configurar Grade/Formulário do menu de modo) | +232 / −150 (6 arquivos) | 1 (QA aprovou de primeira) | 15 min (aberto 18:17, integrado 18:32 UTC; inclui a espera pelo QA) | 250 s no job obrigatório (E2E 206 s) | 877 / 877 no repositório; no arquivo 2 / 2 (`max-lines-per-function` 435 → 313 linhas, `complexity` 41 → 32); 0 erros | ver nota abaixo |
| tickets.service.ts | 1645 (1554 antes da formatação do #608) | fachada 186; `ticket-operation-context` 77, `ticket-sla` 236, `ticket-protocol` 62, `ticket-creation` 212, `ticket-list-query` 263, `ticket-detail` 205, `ticket-status-change` 261, `ticket-field-updates` 261, `ticket-removal` 136 (em `apps/api/src/tickets/`) | pasta `tickets/` 912 / 912 (34 suítes); api inteira 4888 / 4888 (223 suítes). Um teste mudou de caminho, não de número: ver nota. Depois, a pedido do dono, +89 casos em 9 specs novos: api 4977 / 4977 (232 suítes) | os 10 arquivos somados, instruções / ramos / funções / linhas: 90,45 / 80,88 / 90,48 / 90,78 → 91,73 / 80,88 / 91,23 / 92,02 (ramos 258/319 nos dois); global da api 93,58 / 81,88 / 92,77 / 94,03 → 93,64 / 81,88 / 92,77 / 94,10; com os testes novos, arquivos 99,60 / 97,49 / 96,49 / 99,59 e global 94,27 / 82,95 / 93,02 / 94,75 | +3325 / −1544 (23 arquivos): código +1800 / −1539, testes novos e helper +1525 / −5 | 1 (QA aprovou de primeira, no SHA já com os testes novos) | 50 min (aberto 19:41, integrado 20:31 UTC; inclui a espera pelo QA) | 335 s no job obrigatório, numa execução só (E2E 190 s); ver 4.1 | 877 / 877 no repositório; nos arquivos 34 / 34 (`max-lines` sai; `findTicketDetail` passa a 151 linhas, 1 acima do limite, porque o Prettier quebrou a assinatura com `ctx`); 0 erros | ver nota abaixo |
| worklogs.service.ts, parte 1 (#623) | 1413 | fachada parcial 862; `worklog-operation-context` 55, `worklog-commercial-context` 150, `worklog-agenda-limit` 139, `worklog-pre-appointments` 403 (em `apps/api/src/worklogs/`). A parte 2 leva o lançamento e o resto até menos de 500 | api 4977 / 4977 (232 suítes), testes inalterados | o service sozinho antes: 95,28 / 91,18 / 98,33 / 96,4 (instruções / ramos / funções / linhas). Os 5 arquivos somados depois: 95,77 / 91,18 / 98,53 / 96,79. Ramos 362/397 nos dois; as 18 instruções e 13 linhas sem cobertura são as mesmas, só mudaram de arquivo. Global 94,27 / 82,95 / 93,02 / 94,75 → 94,31 / 82,95 / 93,07 / 94,78 | +843 / −642 (7 arquivos), quase todo o código movido (o registro dizia +842 / −641 antes do último commit do PR; achado menor do QA) | 1 (QA aprovou de primeira) | 20 min (aberto 02:52, integrado 03:12 UTC de 2026-12-01; inclui a espera pelo QA) | 298 s no job obrigatório no run 46564393568 (E2E 194 s); passo do gate 4 s, com o Prettier conferindo os 5 arquivos | 877 / 877 no repositório (o arquivo segue na lista de legado até a parte 2); 0 erros | ver nota abaixo |
| worklogs.service.ts, parte 2 (#625) | 862 (depois da parte 1; 1413 no original) | fachada 353; `worklog-creation` 379, `worklog-valuation` 131, `worklog-value-mask` 29 (em `apps/api/src/worklogs/`). Sai da lista de legado | api 4977 / 4977 (232 suítes), testes inalterados | os 5 arquivos da parte 1 somados: 95,77 / 91,18 / 98,53 / 96,79. Os 8 arquivos somados depois: 95,86 / 91,18 / 98,51 / 96,86. Ramos 362/397 nos dois; funções 66/67 contra 67/68, porque saíram as delegações `can` e `ticketWhere` e entrou a de `create` (a não coberta é a mesma). Global 94,31 / 82,95 / 93,07 / 94,78 → 94,31 / 82,95 / 93,06 / 94,79 | +576 / −542 (8 arquivos) | 1 (QA aprovou de primeira) | 25 min (aberto 03:32, integrado 03:57 UTC de 2026-12-01; inclui a espera pelo QA) | 345 s no job obrigatório no run 46569250009 (E2E 199 s); passo do gate 5 s, com o Prettier conferindo 4 arquivos; preenchido no PR da #627 | catraca `max-lines` 24 → 23 (baixada no PR com `--atualizar`); 877 → 876 avisos; 0 erros | ver nota abaixo |
| reports.service.ts (#627) | 865 | fachada 69; `report-operation-context` 27, `report-access` 68, `report-workload` 52, `report-billing` 136, `report-response-time` 111, `report-dashboard-summary` 368, `report-dashboard-panels` 264 (em `apps/api/src/reports/`). Sai da lista de legado | api 4977 / 4977 (232 suítes), testes inalterados | o service sozinho antes: 87,39 / 75,26 / 100 / 90,06 (instruções / ramos / funções / linhas). Os 8 arquivos somados depois: 88,97 / 75,27 / 100 / 91,36. Ramos 213/283 nos dois; as 43 instruções e 31 linhas sem cobertura são as mesmas, só mudaram de arquivo; funções 34/34 → 43/43 (as funções novas e as delegações da fachada). Global 94,31 / 82,95 / 93,06 / 94,79 → 94,36 / 82,95 / 93,11 / 94,83 | código +1063 / −834 (13 arquivos, antes do registro), quase todo movido | 1 (QA aprovou de primeira) | 17 min (aberto 04:24, integrado 04:41 UTC de 2026-12-01; inclui a espera pelo QA) | 357 s no job obrigatório no run 46575499577 (E2E 162 s); passo do gate 5 s; preenchido no PR da #629 | catraca `max-lines` 23 → 22 (baixada no PR com `--atualizar`); 876 → 875 avisos. No arquivo, 7 avisos antes; nos arquivos novos, 6 (`max-lines` sai; `getDashboardSummary` 306 linhas e complexidade 50, antes 432 e 78; `getBillingReport` complexidade 34 e os 3 `data` de `getWorkloadReport` vieram junto); 0 erros | ver nota abaixo |
| permission-catalog.ts (#629) | 753 | `permission-catalog` 40 (tipos reexportados, `PERMISSION_CATALOG` montado pelos blocos, `PERMISSION_KEYS`, `isValidPermissionKey`); `permission-definition` 15; blocos `permission-catalog-administrative` 99, `-client` 119, `-management` 104, `-reporting` 59, `-technical` 175, `-rbac-523` 205 (em `apps/api/src/permission-groups/`). Sai da lista de legado | api 4977 / 4977 (232 suítes), testes inalterados | o arquivo sozinho antes: 100 / 100 / 100 / 100 (instruções 11/11, ramos 2/2, funções 3/3, linhas 11/11). Os 8 arquivos somados depois: 100 / 100 / 100 / 100 (instruções 31/31, ramos 2/2, funções 4/4, linhas 30/30); os ramos são os 2 do `enum`, as instruções a mais são os `import`/`export` dos arquivos novos. Global 94,36 / 82,95 / 93,11 / 94,83 → 94,38 / 82,95 / 93,11 / 94,85 | código +795 / −732 (8 arquivos), mais 2 linhas de configuração do gate; quase todo movido | 1 (QA aprovou de primeira) | 15 min (aberto 05:00, integrado 05:15 UTC de 2026-12-01; inclui a espera pelo QA) | 272 s no job obrigatório no run 46579776320 (E2E 175 s); passo do gate 3 s; preenchido no PR da #631 | catraca `max-lines` 22 → 21 (baixada no PR com `--atualizar`); 875 → 874 avisos. No arquivo, 1 aviso antes (`max-lines`); nos arquivos novos, 0; 0 erros | ver nota abaixo |
| contracts.service.ts (#631) | 559 | serviço 345; `contract-persistence` 118 (relações, campos de condição e de financeiro, máscara do financeiro, dados gravados, termo e ciclo de vida), `contract-validation` 131 (campos, mesas e aprovação) (em `apps/api/src/contracts/`). Sai da lista de legado | api 4977 / 4977 (232 suítes), testes inalterados | o service sozinho antes: 85,23 / 74,91 / 84,85 / 86,50 (instruções 150/176, ramos 206/275, funções 28/33, linhas 141/163). Os 3 arquivos somados depois: 86,17 / 74,91 / 84,85 / 87,50 (instruções 162/188, ramos 206/275, funções 28/33, linhas 154/176). As 26 instruções e 22 linhas sem cobertura são as mesmas, só mudaram de arquivo; as a mais são os `import`/`export` dos arquivos novos. Global 94,38 / 82,95 / 93,11 / 94,85 → 94,39 / 82,95 / 93,11 / 94,86 | código +292 / −257 (3 arquivos), mais 2 linhas de configuração do gate; quase todo movido | 1 (QA aprovou de primeira) | 12 min (aberto 05:31, integrado 05:43 UTC de 2026-12-01; inclui a espera pelo QA) | 225 s no job obrigatório no run 46583603610 (E2E 195 s); passo do gate 4 s; preenchido no PR da #633 | catraca `max-lines` 21 → 20 (baixada no PR com `--atualizar`); 874 → 873 avisos. No arquivo, 56 avisos antes (53 `id-denylist`, 2 `complexity`, 1 `max-lines`); nos 3 arquivos depois, 55 (os mesmos 53 e 2, entre eles a complexidade 64 da transação de `update`, que ficou no service); 0 erros | ver nota abaixo |
| ReportsPage.tsx (#633) | 539 | página 127; `ReportsBillingTab` 290, `ReportsWorkloadTab` 91, `ReportsSortableTable` 78 (ordenação, `SortableTh` e `formatHours`, comuns às duas tabelas) (em `apps/web/src/components/reports/`). Sai da lista de legado | `ReportsPage.test.tsx` 25 / 25 (o único arquivo de teste que renderiza a página), testes inalterados; suíte web inteira 2989 / 2989 (216 arquivos) | só os arquivos do componente, sem `.stories`, instruções / ramos / funções / linhas: a página sozinha antes 88,89 (88/99) / 94,34 (100/106) / 79,17 (38/48) / 88,17 (82/93); os 4 arquivos somados depois 89,11 (90/101) / 94,34 (100/106) / 80,00 (40/50) / 88,42 (84/95). As 11 instruções, 10 funções e 11 linhas sem cobertura são as mesmas, só mudaram de arquivo; as a mais são os 2 componentes novos, exercitados pelos mesmos testes | código +480 / −433 (4 arquivos), mais 1 linha de configuração do gate e 1 da catraca; quase todo movido | a preencher | a preencher | a preencher | catraca `max-lines` 20 → 19 (baixada no PR com `--atualizar`); 873 → 872 avisos. No arquivo, 3 avisos antes (`max-lines` 512, `max-lines-per-function` 376 linhas, `complexity` 43); depois, 2: a complexidade da página caiu para 24 e `ReportsBillingTab` tem 217 linhas numa função (ver nota); 0 erros | ver nota abaixo |

Nota da #602 (`MyAccountPage`, 2026-11-30): a divisão foi por aba (cada aba tem formulário, estado e regras próprias), com a página como casca e a mesma exportação `MyAccountPage`, então nenhum teste precisou mudar. Os comentários de porquê foram movidos com o código a que se referem. Renomes por nome específico (CLAUDE.md, regra 2): `handleCreate` → `submitNewToken`, `handleCopy` → `copyTokenToClipboard`, `handleClose` → `dismissCreatedToken`, e `data` → `changePasswordResponse` na troca de senha. O painel "token recém-criado" virou o componente `CreatedTokenNotice`, no mesmo arquivo, porque `ApiTokensTab` tinha 179 linhas e o hook da fase 2 avisou (limite de 150 por função). Medido com `vitest run` nos 3 arquivos de teste que exercitam a página, antes e depois; `nx typecheck web` passa; `eslint` nos 4 arquivos sem aviso.

O que deu errado ou quase: (a) o hook da fase 2 disparou ao vivo na primeira escrita de um arquivo novo, o que é a primeira prova real de que ele carrega depois do merge; (b) um comentário meu dizia que "o servidor guarda apenas o hash" do token, afirmação que o código não sustenta: foi trocada pelo que a própria tela já diz ("ele não será exibido novamente"), por regra 3; (c) o `node_modules/@vitest` tem dois diretórios `Cu...` que parecem sobra de instalação interrompida (mesmo padrão do incidente 1); não foram tocados nem afetaram os testes.

Depois do merge: o job `Fechar issues entregues` do CD falhou na primeira tentativa (`GhError: unexpected end of JSON input`, resposta vazia da API `compare` do GitHub); o deploy já estava verde. Reexecutado só esse job (`gh run rerun --failed`), passou e fechou a #602. Classificado como ambiente (transitório); se repetir, vira bug de `scripts/close_delivered_issues.py`.

Nota da #603 (`users.service.ts`, 2026-11-30): o corte foi pelo que não depende de estado da classe, não por responsabilidade de negócio, para não mexer em construtor, injeção (`@Optional() access`, `scope`) nem na ordem das chamadas ao Prisma: tipos e `USER_GROUPS_INCLUDE` (`users.types.ts`), filtro e paginação da listagem (`users.list-query.ts`), mapeadores (`users.mappers.ts`) e tradução dos erros de escrita do Prisma (`users.write-errors.ts`). `UsersService` mantém `toSafeUser` como método público delegando, e reexporta `SafeUser`, `UserWithGroups` e `PaginatedUsers`, então nenhum dos 11 importadores e nenhum teste mudou. Os comentários de porquê foram movidos com o código (DMTE-84, DMTE-550, DMTE-551, #578). Primeiro corte ficou em 532 linhas brutas: o ESLint (`max-lines` ignora brancos e comentários) já aprovava, mas a regra do CLAUDE.md é de menos de 500 linhas e o `scripts/medir_qualidade.py` conta linhas brutas, então fiz um segundo corte (mapeadores e `writeUnique`) até 490. O que deu errado: (a) ao remover as constantes do serviço esqueci `UNIQUE_CONSTRAINT_VIOLATION`, que `create` e `updateProfile` ainda usam; o ESLint não pega (sem regra type-aware) e o `nx typecheck api` pegou, o que confirma que o typecheck é o gate certo para esse tipo de refatoração; (b) `node_modules/prettier` estava quebrado (link sem destino) e `prettier.cjs` não existia; `pnpm install --frozen-lockfile` resolveu sem mexer no lockfile (mesmo padrão do incidente 1, ambiente local). Não provado: nenhum teste exercita os ramos de chave estrangeira e de registro inexistente de `writeUnique`, então a equivalência desses dois ramos vem de a função ter sido movida sem alteração de texto, não de teste.

Nota da #604 (`EzEntityToolbar.tsx`, 2026-11-30): o corte foi pelo que não guarda estado: o menu de modo, o menu de ações e o par Anterior/Próximo viraram componentes que só recebem props (`EzEntityToolbarModeDropdown`, `EzEntityToolbarActionsDropdown`, `EzEntityToolbarRecordNavigation`). Os estados `isModeMenuOpen` e `isActionsMenuOpen`, as refs e o `mousedown` fora do menu ficaram na barra, então há um único listener e a ordem de renderização não mudou. A exportação `EzEntityToolbar` e `EzEntityToolbarProps` continua no mesmo caminho, nenhum importador e nenhum teste mudou. Os nomes `EzEntityToolbarModeDropdown`, `EzEntityToolbarActionsDropdown` e `EzEntityToolbarRecordNavigation` não existiam no repositório (busca antes de criar). Os comentários de porquê que acompanham o código movido (rótulos de seção e o `onClose`, que registra que o estado fica na barra) foram levados junto; os que ficaram na barra (DMTE-531, o aviso do `contents` e do contador) não foram tocados. Medido: 549 → 423 linhas brutas; `nx typecheck web` passa; ESLint 0 erros; Prettier duas vezes sem mudança; suíte web inteira 2989 passaram em 294 s, sem estouro do `SetPasswordPage` AC-19 desta vez.

O que deu errado ou quase: (a) a tabela do piloto dizia 513 linhas, número anterior à formatação do #608; o arquivo tinha 549; (b) o primeiro comando em lote falhou por erro de aspas no shell e não escreveu nada, refeito com arquivos escritos um a um; (c) a barra continua com um componente de 313 linhas e complexidade 32, acima dos limites de 150 e 20, porque a meta da entrega era menos de 500 linhas brutas sem mudar comportamento, não zerar os avisos. Dividir os botões de exclusão, duplicação e anexos é a próxima etapa possível, se o dono quiser.

Não provado: a cobertura do menu de modo continua parcial (nenhum teste clica em Modo Formulário nem em Configurar Grade/Formulário no menu), então a equivalência desses ramos vem de o JSX ter sido movido sem alteração de texto, não de teste. A aparência (classes `max-sm`) não foi conferida no navegador; as classes foram copiadas sem alteração. O `.stories` não foi executado.

Nota da #605 (`tickets.service.ts`, 2026-11-30): o corte foi por operação, porque a classe era quase só métodos longos e separar só o que não tem estado (como na 3b) deixaria uns 1000 linhas. O `TicketsService` virou fachada: construtor, injeção (`@Optional()` de `deskAccess` e `scope`), `withTransaction` e assinaturas públicas ficaram iguais, e cada método delega a uma função `ticket-*.ts` que recebe um `TicketOperationContext` montado no construtor com os mesmos campos. O clone de transação, portanto, entrega às funções o cliente da transação e o emissor que adia eventos, como antes. `remove` e `updateParent` continuam chamando o `findOne` do próprio service (pelo `ctx.findOne`), não a função direto. Os corpos foram recortados por script (faixas de linhas do original, `this.` → `ctx.`), sem redigitação; um segundo script confirmou que todo comentário do original está em algum dos novos arquivos (a única linha alterada aponta o comentário do protocolo para `ticket-creation.ts`). Os nomes novos (`TicketOperationContext`, `createTicket`, `findTickets`, `findTicketDetail` etc.) não existiam no repositório (busca antes de criar).

Desvio do AC-06 (testes inalterados), com causa: `ticket-description-writers.spec.ts` lê `tickets.service.ts` pelo caminho e exige o texto `ticketDescriptionFields(`. Depois do corte, quem grava a descrição é `ticket-creation.ts` e `ticket-field-updates.ts`; pôr a chamada de volta na fachada só para o texto bater seria enganar o teste. O caso passou a exigir o helper nos dois arquivos (mais estrito, mesmo número de casos); a varredura geral de escritores, no mesmo spec, não mudou. Também ficou na fachada um `allowedStatusesForReader` público só delegando, porque `desk-access-wiring.rbac-2e1.spec.ts` chama esse método direto (`(service as any)`); sem ele, 2 casos falharam com `is not a function`. A primeira busca por acessos a privados (`service['x']`) não pegou esse formato; a segunda procurou `as any).nome` em várias linhas.

O que deu errado: (a) o typecheck apontou `prisma` declarado e não lido (TS6138) e o delegate privado não lido (TS6133); resolvido tirando `private readonly` do parâmetro e deixando o delegate público; (b) o relatório de cobertura local só sai em HTML; medi com `--coverageReporters=json-summary` no ramo e na versão da `main` (arquivos novos postos de lado), na mesma máquina. Medido também: `nx build api` passa; Prettier sem mudança nos 11 arquivos tocados. As funções sem cobertura passaram de 4 para 5 porque um método já sem teste agora tem também a delegação na fachada; as linhas sem cobertura são as mesmas. Avisos herdados que continuam: complexidade de `findTickets` (38), `findTicketDetail` (26) e `changeTicketStatus` (21), e as chaves `data` do Prisma.

Testes novos da #605 (2026-11-30, pedido do dono depois do corte): um spec por arquivo novo (`ticket-protocol`, `ticket-sla`, `ticket-creation`, `ticket-list-query`, `ticket-detail`, `ticket-status-change`, `ticket-field-updates`, `ticket-removal`, `ticket-operation-context`), 89 casos que chamam as funções direto com um contexto de mentira (`apps/api/src/testing/fake-ticket-operation-context.ts`; fica em `src/testing/` porque o build da api exclui essa pasta e não carrega os tipos do Jest). Miraram as linhas que a medição deixou sem cobertura, entre elas `updateParent`, que não tinha teste nenhum (ciclo, pai inexistente, pai de si mesmo, protocolo em minúsculas). É uma exceção ao "mesmo número de casos" do AC-06, pedida pelo dono; nenhum teste existente mudou por causa dela. Por serem testes de caracterização, passam de primeira; a prova de que pegam defeito é a mutação: 28 mutantes em produção, 24 mortos na primeira rodada. Dois sobreviventes eram lacunas dos testes (sobrescrita só de `resolveHours`; base existente do prazo de resposta em `addSlaHours`), com casos acrescentados, e os dois morreram na segunda rodada. Um mutante não foi aplicado por erro de indentação no script e morreu na segunda rodada. Sobrevive 1, equivalente: `reply?.trim()` → `reply` em `changeTicketStatus`, porque uma resposta só de espaços vira `''` e o comentário não é criado do mesmo jeito. Restam sem cobertura 2 ramos em `ticket-detail` e `ticket-removal` e, na fachada, o emissor adiado do `withTransaction` e o `allowedStatusesForReader` (fora do escopo pedido, que era os arquivos novos).

Nota da #623 (`worklogs.service.ts`, parte 1, 2026-11-30): é o primeiro arquivo da ordem D10, no molde da 3d. Pela regra do checkpoint (acima de cerca de 2000 linhas de código alteradas, dois PRs), o corte sai em duas partes. Esta parte cria o `WorklogOperationContext`, montado no construtor com as mesmas dependências injetadas, e tira o que tem fronteira clara: a empresa comercial e os contratos que cobrem o período (`commercialContext`, `contractCovers`), a janela e o limite de horas da agenda (`inspectWindow`, `windowFor`, `windowBreak`, `lockAppointment`, `limitBreak`, `assertWithinLimit` etc.) e os pré-apontamentos (cronômetro). O lançamento (`create`, 363 linhas), a valoração, a listagem, a exclusão e a auditoria ficam para a parte 2. Os dois primeiros arquivos novos servem às duas partes, então o `create` já os chama direto. `can` e `ticketWhere` ficaram na fachada como delegações de uma linha, porque o código que fica os usa em muitos lugares; a parte 2 os tira. Os corpos foram recortados por script (faixas de linhas conferidas por marcos, `this.` → `ctx.` ou chamada direta), mantendo os nomes originais para o diff ser só movimento. Um segundo script confirmou que todo comentário do original está em algum dos arquivos novos ou na fachada. Medido também: `nx typecheck api` e `nx build api` passam, a catraca do gate (#606) não mudou (877) e o Prettier passa nos 5 arquivos.

O que deu errado: (a) a busca por testes que dependem da forma do código, feita antes do corte, filtrou por "worklog" na mesma linha e não pegou `scope-injection.rbac-2e2.spec.ts`. Esse teste lista as classes num `it.each` e lê `service['scope']`. O corte tirou o `private readonly` do `scope` (só as operações o liam) e o caso caiu (4976 / 4977). Resolvido sem mexer no teste: o `scope` voltou a ser propriedade e o contexto o lê de `this.scope`, com um comentário de porquê. Lição para a regra 1 do `CLAUDE.md`: buscar `['membro']` para cada parâmetro do construtor, sem filtrar pelo nome da classe. (b) Um primeiro passo do script esqueceu a vírgula depois do `ctx` nos cabeçalhos quebrados em várias linhas; o Prettier recusou o arquivo e o corte foi refeito do zero a partir do original.

Nota da #625 (`worklogs.service.ts`, parte 2, 2026-12-01): fecha o arquivo. O lançamento (`create` → `createWorklog`, porque `create` sozinho não diz o quê), a valoração (`computeValuation`) e a máscara de valor (`maskValue`) saíram por script, no mesmo método da parte 1. As importações dos arquivos novos entraram só se o corpo usa o nome. As delegações `can` e `ticketWhere` saíram da fachada, que passa a chamar `worklogCan(this.operations, ...)` e `worklogTicketWhere(this.operations, ...)`. Ficam na fachada as operações curtas: contratos elegíveis, empresa comercial, listagem, exclusão e auditoria. O arquivo caiu para 353 linhas e saiu de `eslint.legacy-grandes.mjs`, que agora tem 23 entradas. A catraca de `max-lines` foi baixada no mesmo PR, como pede o `CLAUDE.md`. `nx typecheck api`, `nx build api` e o Prettier passam, e o único comentário que não está igual é o da fachada, escrito na parte 1 e reescrito agora.

O que deu errado: de novo um teste de injeção. `scope-injection.rbac-2e1.spec.ts` lê `service[field]`, com o campo vindo de uma tabela (`'deskAccess'`). A busca por `['deskAccess']`, ensinada pela parte 1, não tem como achar isso. O corte tirou o `private readonly` do `deskAccess` (só as operações o liam) e o caso caiu (4976 / 4977). Resolvido sem mexer no teste: o `deskAccess` voltou a ser propriedade, lido pelo contexto. A regra 1 do `CLAUDE.md` foi corrigida: procurar o nome da classe nas specs de injeção (`moduleRef.get`) e, na dúvida, manter como propriedade todo parâmetro do construtor que já era propriedade.

Nota da #627 (`reports.service.ts`, 2026-12-01): segundo arquivo da ordem D10, no molde da 3d. A classe era quase só métodos longos (4 públicos e 4 privados), então virou fachada: construtor, injeção (`@Optional()` do `scope`) e assinaturas públicas iguais, e cada operação foi para uma função `report-*.ts` que recebe o `ReportOperationContext` montado no construtor. Os 4 parâmetros do construtor continuam propriedades, porque `scope-injection.rbac-2e1.spec.ts` lê `service['scope']`; a fachada os lê ao montar o contexto. Nomes que ficariam genéricos fora da classe ganharam o conceito: `getWorkload` → `getWorkloadReport`, `getBilling` → `getBillingReport`, `getSummary` → `getDashboardSummary`, `ticketWhere` → `reportTicketWhere` (busca antes de criar: nenhum existia). Os valores padrão de `filters` e `referenceDate` ficam só na função; a fachada recebe os parâmetros como opcionais e os repassa, para não duplicar o ramo do padrão na cobertura. Os corpos foram recortados por script (faixas de linhas conferidas por marcos, `this.` → `ctx.`), e um segundo script confirmou que todo comentário do original está em algum arquivo novo. Diferente da 3d e da #623/#625, um método sozinho (`getSummary`, 497 linhas) passava do limite, então não bastou mover métodos inteiros. O laço de chamados e o objeto devolvido ficam em `report-dashboard-summary.ts`, e os blocos que não dependem do laço viraram funções em `report-dashboard-panels.ts` (tendência de 30 dias, horas do mês, mesas e agentes, conversas e compromissos). Cada bloco é a faixa original sem alteração de texto, mais um `return` com as variáveis que o resto do método usava. A ordem das consultas ao banco ficou a mesma (chamados, apontamentos do mês, mesas, agentes, escopo de compromissos, compromissos), e o mesmo `now` é passado para as funções. `nx typecheck api`, `nx build api` e o Prettier passam nos 8 arquivos. A lição do método longo foi para a regra 1 do `CLAUDE.md`.

O que deu errado: `CLOSED_STATUSES` é usado pelo laço e pela tendência de 30 dias, e o primeiro corte o deixou só no arquivo do resumo. O `nx typecheck api` pegou (TS2304 em `report-dashboard-panels.ts`), e a constante passou a ser exportada pelo arquivo dos painéis, sem import circular. Não provado: os blocos de `catch` das consultas opcionais do dashboard (apontamentos, mesas, agentes, compromissos) seguem sem teste, como antes. A equivalência deles vem de o texto ter sido movido sem alteração, não de teste. A fachada fica em 75 % de ramos: os que faltam são os do metadado que o TypeScript emite para os tipos dos parâmetros do construtor (`typeof X === 'undefined' ? Object : X`), os mesmos que a classe original já tinha nas linhas 39 a 42 e que entram na mesma soma de ramos (213/283 nos dois lados).

Nota da #629 (`permission-catalog.ts`, 2026-12-01): terceiro arquivo da ordem D10. Não é service, é um catálogo de dados (136 entradas num único array), então não cabe o molde de fachada e contexto: o corte é por bloco do catálogo, o mesmo que o comentário do topo já descreve (os 5 blocos da tela do Tiflux), mais um sexto bloco com as chaves das fases 1a a 1i do tracker #523, que vinham depois das técnicas. Cada bloco é a faixa original de linhas sem alteração de texto, comentários junto, num arquivo `permission-catalog-*.ts` que exporta um array (`ADMINISTRATIVE_PERMISSIONS`, `CLIENT_PERMISSIONS`, `MANAGEMENT_PERMISSIONS`, `REPORTING_PERMISSIONS`, `TECHNICAL_PERMISSIONS`, `RBAC_TRACKER_523_PERMISSIONS`; nenhum nome existia antes). `PERMISSION_CATALOG` continua no mesmo caminho e é montado espalhando os blocos na ordem original, então as entradas, a ordem, `PERMISSION_KEYS` e `isValidPermissionKey` não mudam. O `enum PermissionCategory` e a interface foram para `permission-definition.ts` e são reexportados por `permission-catalog.ts`. Ficar no arquivo principal faria os blocos importarem dele, e esse import circular deixaria o `enum` indefinido quando os blocos são avaliados. Os corpos foram recortados por script (faixas conferidas por marcos); o mesmo script confirmou que todo comentário do original está em algum arquivo e que as linhas não vazias dos blocos, na ordem, são as do original. Uma comparação em tempo de execução (`ts-node`, versão da `main` contra a nova) deu o mesmo JSON para `PERMISSION_CATALOG`, `PERMISSION_KEYS`, `PermissionCategory` e a lista de exportações. Antes do corte, a busca não achou teste que leia o arquivo pelo caminho, `jest.mock` do módulo nem snapshot; os 4 specs do catálogo e os demais importadores só usam as exportações. `nx typecheck api`, `nx build api` e o Prettier passam; o arquivo saiu de `eslint.legacy-grandes.mjs` (22 entradas agora; o comentário do topo daquele arquivo, que cita o catálogo entre as exceções do #607, ficou como histórico). A lição do arquivo de dados (blocos espalhados na ordem, tipos em arquivo próprio) foi para a regra 1 do `CLAUDE.md`.

O que deu errado: o primeiro passo do script recusou o original, porque a cópia de trabalho no Windows tem CRLF (`core.autocrlf=true`; no índice é LF). O script passou a normalizar para LF antes de conferir os marcos e grava os arquivos novos em LF, o padrão do Prettier (`endOfLine`), que é como o índice já guarda tudo. Ao corrigir a linha do script com `sed`, as sequências de escape de CR e LF viraram quebras de linha reais e o Python recusou o script; a correção foi feita com `chr(13)` e `chr(10)`. Nenhum dos dois erros chegou ao código. Na primeira escrita desta nota, um CR solto entrou no registro e o Git passou a tratar o arquivo como binário (`git ls-files --eol` mostrou `w/-text`, e o diff virou o arquivo inteiro); foi tirado antes do commit. Não provado: a tela de grupos de permissão (web) não foi aberta no navegador; a garantia de que ela recebe a mesma lista na mesma ordem vem da comparação em tempo de execução, não de um teste de ponta a ponta.

Nota da #631 (`contracts.service.ts`, 2026-12-01): último arquivo da api na ordem D10. Com 559 linhas, bastava tirar o que não guarda estado, como na #603 (`users.service`). Não precisou de fachada nem de contexto. O construtor, a injeção (`@Optional()` do `scope`) e os 3 parâmetros como propriedades não mudaram, nem as assinaturas públicas e a ordem das chamadas ao Prisma. As consultas (`findAll`, `findOne`, `preflight`, `remove`), as transações de `create` e `update` e `readableWhere` ficaram na classe, porque leem `this.prisma`, `this.access` ou `this.scope`. Saíram como funções: as constantes de relações e de campos, a máscara do financeiro e a montagem dos dados gravados (`contract-persistence.ts`), e as validações de campos, mesas e aprovação (`contract-validation.ts`). As de mesas e aprovação recebem o `db` da transação do chamador, como antes, então continuam dentro dos mesmos `FOR UPDATE`. Fora da classe, nomes genéricos ganharam o conceito (regra 2): `relations` virou `CONTRACT_RELATIONS`, `conditions` virou `CONTRACT_CONDITION_FIELDS` e `finances` virou `CONTRACT_FINANCIAL_FIELDS`. Os métodos também: `mask` virou `maskContractFinancials`, `validate` virou `validateContractFields`, e assim `persistenceData`, `termData`, `lifecycleData`, `validateDesks` e `validateApproval`. Nenhum desses nomes existia antes (busca feita antes de criar). Os corpos foram recortados por script, a partir do original no índice do Git, com faixas conferidas por marcos e `this.x(` trocado pela chamada direta. Antes do corte, procurei testes que leem o arquivo pelo caminho, membros privados (`service['x']`, `as any).x`) e `jest.mock` do módulo, e não achei nenhum. As specs de injeção (`scope-injection.rbac-2e1`, `scope-wiring.rbac-2e1`) leem `scope`, que continua propriedade. `nx typecheck api`, `nx build api` e o Prettier passam nos 3 arquivos. O arquivo saiu de `eslint.legacy-grandes.mjs`, que agora tem 21 entradas. O comentário do topo daquele arquivo, que cita o `contracts.service` entre as exceções do #607, ficou como histórico.

O que deu errado: nada quebrou. O typecheck e a suíte passaram de primeira. O original não tinha nenhum comentário, então a conferência de que todo comentário continua em algum arquivo passou sem conferir nada. Os dois arquivos novos ganharam um comentário de porquê no topo. Não provado: os ramos sem cobertura continuam sem teste, como antes. Em `contract-validation`, nenhum teste passa organização vazia, `active` ou `approved` que não seja booleano, escopo inválido, modalidade inexistente, mesas duplicadas ou organização inexistente. Em `contract-persistence` (69 % de ramos), ficam sem teste a conversão de `endsAt` e `adjustmentDate` e os valores padrão (`??`) de `contractTermData` e `contractLifecycleData`. A equivalência deles vem de o texto ter sido movido sem alteração, não de teste.

Nota da #633 (`ReportsPage.tsx`, 2026-12-01): primeira página do web na ordem D10, do menor para o maior. Com 539 linhas, bastou o corte por aba, como na `MyAccountPage` (#602). As abas Carga de Trabalho e Faturamento Base viraram `ReportsWorkloadTab` e `ReportsBillingTab`, que só recebem props. A ordenação (`SortState`, `nextSort`, `sortRows`), o cabeçalho ordenável `SortableTh` e `formatHours`, usados pelas duas tabelas, foram para `ReportsSortableTable.tsx`. O que só o faturamento usa (mensagens de erro do REP-02, `sumBy`, `formatBrl`, colunas, legenda e valores de ordenação) foi junto com a aba. Ficaram na página o estado das duas ordenações, os filtros na query string (REP-07), as três consultas e a escolha da aba. Descer o `useState` da ordenação para a aba mudaria o comportamento: a aba desmonta na troca, e a ordenação escolhida, que hoje sobrevive à ida e volta, voltaria ao padrão. A aba Resultado gerencial já era um componente (`CommercialReport`) e não mudou. A exportação `ReportsPage` continua no mesmo caminho, o único importador (`App.tsx`) e nenhum teste mudaram. Os nomes novos não existiam no repositório (busca antes de criar). `formatHours` saiu de dentro da página para o escopo do módulo, sem mudar o texto, porque não lia nada do componente. Os corpos foram recortados por script (faixas de linhas do original no índice do Git, conferidas por marcos), e o mesmo script confirmou que os 6 comentários do original estão em algum arquivo. Os 3 arquivos novos ganharam um comentário de porquê no topo. Antes do corte, a busca não achou teste que leia o arquivo pelo caminho nem `vi.mock` de módulo da página: `ReportsPage.test.tsx` só simula `lib/api`, e `App.test.tsx` não abre `/reports`. `nx typecheck web` e `nx build web` passam, o Prettier não mudou nada na segunda passada, e o arquivo saiu de `eslint.legacy-grandes.mjs`, que agora tem 20 entradas. `medir_qualidade.py` foi de 21 para 20 arquivos acima de 500 linhas brutas.

O que deu errado ou quase: (a) a cópia de trabalho do `eslint.legacy-grandes.mjs` está em CRLF (`core.autocrlf=true`), e o primeiro script, que procurava a linha com LF, parou na conferência antes de gravar. Foi refeito normalizando para LF, que é como o índice guarda o arquivo. (b) `ReportsBillingTab` ficou com 217 linhas numa função, acima do limite de 150 do `max-lines-per-function`. O aviso não é novo, é o mesmo da página (376 linhas antes) que mudou de lugar, e a catraca dessa regra não mudou (83). A meta era ficar abaixo de 500 linhas brutas sem mudar comportamento. Separar o rodapé de totais ou os filtros do faturamento pode ser a próxima etapa, se o dono quiser. (c) Na tarefa, as linhas das #627 e #629 vinham marcadas como "a preencher", mas o registro já as tinha preenchido nos PRs da #629 e da #631. Só a linha da #631 foi preenchida aqui, com `gh pr view 632` e `gh run view 46583603610`. Não provado: a aparência não foi conferida no navegador, e as classes foram copiadas sem alteração. As linhas sem cobertura continuam sem teste, como antes: nenhum teste ordena pela coluna Atendente nem por Cliente / Organização (então a comparação de texto de `sortRows` não roda), nenhum ordena o faturamento pelas colunas além de Horas Faturáveis, e nenhum troca o contrato no combo. A equivalência delas vem de o JSX ter sido movido sem alteração de texto, não de teste.

### 4.1 Checkpoint da fase 3 (#620, 2026-11-30)

A #605 mandava parar e corrigir o plano se o PR ficasse grande demais ou o fluxo travasse. Resposta medida:

- **O fluxo não travou.** As 4 entregas saíram no mesmo dia, cada uma aprovada pelo QA de primeira, de 15 min a 1 h 31 entre o PR aberto e o merge. O CD ficou verde nas 4. Só falhou uma vez o job de fechar issues, por uma falha passageira da API do GitHub (nota da #602).
- **O PR da 3d foi grande, mas pelos testes pedidos.** São +3325 / −1544 linhas. Sem os testes novos e o helper, o código fica em +1800 / −1539, quase só movido. O QA revisou tudo numa rodada. Para arquivos acima de 1000 linhas, a regra passa a ser: se o corte passar de cerca de 2000 linhas alteradas no código, divide-se em dois PRs. Primeiro o contexto e metade das operações, depois o resto, com a fachada estável entre um e outro.
- **CI: nada indica que o piloto deixou o job mais lento.** As 3 execuções da 3d levaram 335, 349 e 340 s no job obrigatório (branch, branch e fila). Mas as 31 execuções verdes de 2026-11-30 vão de 202 a 412 s, com mediana de 264 s. A faixa da 3d se repete em runs anteriores a ela: 331 s (`main` em `5a9de9da`, run 46341832252), 334 s (`main` em `fa563901`, run 46435874973) e 412 s (PR #615, run 46433448916). O próprio PR deste checkpoint, só de texto, levou 321 s. A dispersão é do runner. Por isso a fase 4 mede a mediana de 5 execuções da `main` ou mais antes de pôr o gate, já que o orçamento é baseline +30 s. Na primeira versão deste registro estava "antes, de 211 a 275 s", o que sugeria uma piora que os dados não sustentam. O QA do #621 pegou o erro.

O que muda no plano:

1. **As lições gerais vão para a regra 1 do `CLAUDE.md`:** escolher o corte pelo formato do arquivo, procurar antes os testes que dependem da forma do código, provar por mutação o teste de caracterização e medir com comando. Assim valem para qualquer agente, não só para quem leu este registro.
2. **A lista restante tem 25 arquivos, não 20.** Hoje `medir_qualidade.py` conta 25 arquivos acima de 500 linhas brutas. A lista de legado do ESLint (`eslint.legacy-grandes.mjs`) tem 24: `TicketForm.tsx` tem 545 linhas brutas, mas fica abaixo de 500 para o `max-lines`, que ignora brancos e comentários. A diferença tem duas causas: a formatação do #608 (`OrganizationsPage` foi de 2247 para 2916 linhas) e 5 arquivos que cruzaram a linha depois do apêndice de 2026-11-29. A régua da regra 1 é a de linhas brutas. Por ela, `TicketForm.tsx` também entra na fila, e a catraca da fase 4 (ESLint) não o enxerga. O apêndice abaixo fica como histórico, e a lista válida é esta.
3. **Ordem (aceita pelo dono em 2026-11-30, D10):**
   - Primeiro os 4 da api: `worklogs.service.ts`, `reports.service.ts`, `permission-catalog.ts` e `contracts.service.ts`. O molde da 3d (fachada + contexto) já está provado, o Jest roda rápido e a mutação é barata.
   - Depois os componentes e páginas do web, do menor para o maior, para calibrar o corte por aba ou parte antes de `EzEntityGrid` e `OrganizationsPage`. Esses dois, acima de 2500 linhas, devem sair em mais de uma entrega.
4. **Cada arquivo ganha a sua issue só quando entra na fila**, não as 25 de uma vez, para o backlog não ficar cheio de cartões parados. Toda issue segue o roteiro das 3a a 3d:
   - medir a cobertura antes;
   - procurar os testes que dependem da forma do código;
   - fazer o corte;
   - passar por `nx typecheck`, testes e build;
   - provar por mutação qualquer teste novo;
   - preencher a linha nesta seção.

Arquivos de produção acima de 500 linhas brutas, `python scripts/medir_qualidade.py .` em 2026-11-30, depois do merge da 3d (`da822ecc`). Todos estão na lista de legado do ESLint, menos o marcado.

- 2916: `apps/web/src/pages/OrganizationsPage.tsx`
- 2547: `apps/web/src/components/ds/EzEntityGrid.tsx`
- 1816: `apps/web/src/components/tickets/TicketWorklogs.tsx`
- 1413: `apps/api/src/worklogs/worklogs.service.ts`
- 1395: `apps/web/src/pages/SchedulePage.tsx`
- 1291: `apps/web/src/pages/DashboardPage.tsx`
- 1205: `apps/web/src/components/tickets/TicketKanban.tsx`
- 1188: `apps/web/src/pages/ServiceDesksPage.tsx`
- 1114: `apps/web/src/pages/VaultPage.tsx`
- 1075: `apps/web/src/pages/KnowledgePage.tsx`
- 865: `apps/api/src/reports/reports.service.ts`
- 859: `apps/web/src/components/contracts/ContractViews.tsx`
- 775: `apps/web/src/pages/UsersPage.tsx`
- 761: `apps/web/src/pages/PermissionGroupsPage.tsx`
- 753: `apps/api/src/permission-groups/permission-catalog.ts`
- 752: `apps/web/src/components/tickets/TicketList.tsx`
- 750: `apps/web/src/pages/DocsPage.tsx`
- 729: `apps/web/src/pages/ContractsPage.tsx`
- 712: `apps/web/src/pages/TechnicalGroupsPage.tsx`
- 703: `apps/web/src/components/ds/EzRichText.tsx`
- 697: `apps/web/src/components/users/UserForm.tsx`
- 559: `apps/api/src/contracts/contracts.service.ts`
- 545: `apps/web/src/components/tickets/TicketForm.tsx` (fora da lista de legado: abaixo de 500 para o `max-lines`)
- 544: `apps/web/src/pages/TicketDetailPage.tsx`
- 539: `apps/web/src/pages/ReportsPage.tsx`

## 5. Matriz de verificações (anti-duplicação)

Regra: cada verificação tem uma configuração única; onde roda é só o lugar de execução.

| Regra | Configuração única | Hook do Claude | CI | Hoje |
|---|---|---|---|---|
| Arquivo com menos de 500 linhas | `eslint.config.mjs` (`max-lines`) | sim (fase 2) | sim: erro fora do legado, catraca no legado (`scripts/gate/catraca-lint.mjs`) | `nx lint` local (fase 1) |
| Nomes genéricos proibidos | `eslint.config.mjs` (`id-denylist`) | sim (fase 2) | catraca (`scripts/gate/catraca-lint.json`) | `nx lint` local (fase 1) |
| Função pequena e complexidade | `eslint.config.mjs` (`max-lines-per-function`, `complexity`) | aviso | catraca (`scripts/gate/catraca-lint.json`) | `nx lint` local (fase 1) |
| Formatação | `.prettierrc` | `prettier --check --end-of-line auto` no arquivo editado (fase 2, depois da 1b) | `scripts/gate/prettier-alterados.mjs`: `prettier --check` só nos arquivos alterados | #607 (fase 1b) formata o repositório |
| Comentário de porquê preservado | revisão humana e do QA (não automatizável) | não | não | `CLAUDE.md` |
| Teste com um comando | `CLAUDE.md` e `nx test` | não | já roda | CI |

## 6. Decisões e incidentes

### Decisões
- 2026-11-29, D1: o hook fica em `.claude/settings.json`, versionado com `git add -f`, porque `.claude/` está em `.git/info/exclude` (regra local) e nada dentro dele é rastreado.
- 2026-11-29, D2: Husky e lint-staged ficam fora; reavaliar na fase 5 só com dados de commits que furaram o CI.
- 2026-11-29, D3 (decidida pelo dono em 2026-11-29: opção C): o repositório é formatado com o Prettier em um PR isolado, só de formatação (#607, fase 1b). Depois dele, o `prettier --check` vale nos arquivos alterados de cada PR. AC-05 da SPEC foi revisado para isso. Histórico: a versão original vetava formatação em massa; o incidente 5 mostrou que verificar só arquivos alterados reprovaria quase todo PR.
- 2026-11-29, D4: o gate de CI entra como passo dentro do job existente, nunca como job novo, para não mudar o nome do check exigido pelo ruleset.

- 2026-11-29, D5: `id-denylist` entra como aviso, não erro: `data` aparece 699 vezes (ex.: `const { data } = useQuery`), então erro quebraria tudo; o número de avisos é a catraca. Escopo do lint = produção (mesmo recorte do baseline).
- 2026-11-29, D6: `max-lines-per-function` 150 e `complexity` 20, ambos como aviso (ver 3.1).
- 2026-11-29, D7: o `lint` por projeto vem do plugin `@nx/eslint/plugin` (inferido, com cache do Nx), sem editar `project.json`.
- 2026-11-29, D8: os PRs desta série usam título `#N: ...` em vez de `DMTE-N`, por decisão do dono. Pendente, fora desta série: atualizar WORKFLOW.md, o template de PR e RELEASE.md para refletir a exceção (ou voltar à regra), em PR próprio; os 12 PRs anteriores (#579 a #597) já divergiam do contrato.
- 2026-11-30, D9: o hook só bloqueia em `error` do ESLint; aviso (legado, nomes genéricos) e Prettier informam, para o agente não "consertar" o que a entrega não toca. A mensagem é limitada a 10 linhas com erros primeiro: a execução real no `MyAccountPage.tsx` (legado) despejava dezenas de avisos no contexto. A lógica fica em `scripts/hooks/`, não em `.claude/`, para só o `settings.json` precisar de `git add -f`.
- 2026-11-30, D10 (decidida pelo dono no checkpoint #620): os arquivos grandes restantes seguem a ordem da seção 4.1. Primeiro os 4 services da api (`worklogs.service`, `reports.service`, `permission-catalog`, `contracts.service`), depois o web, do menor para o maior. `EzEntityGrid` e `OrganizationsPage` saem em mais de uma entrega. Cada arquivo ganha a sua issue só quando entra na fila.

### Incidentes
1. 2026-11-29, ambiente: o `typecheck` local do web falhava com `Cannot find type definition file for 'CuBOWa5b'`. Causa: dois diretórios temporários (`node_modules/@types/Cu9erKOg` e `CuBOWa5b`, cópias de `@types/nodemailer` e `@types/bcryptjs`) deixados por uma instalação interrompida em 2026-11-28 19:49; os pacotes reais continuavam instalados. Ação: removidos só esses dois diretórios. Duas medições anteriores (119 s e 36 s) saíram com código 130 e foram descartadas; a medição de 44 s é a válida. Categoria: ambiente. Não afeta o CI, que instala do zero.
2. 2026-11-29, ambiente ou instável (causa ainda não confirmada): `SetPasswordPage.test.tsx > AC-19` estourou o limite de 15 s localmente, sem nenhuma mudança de código. Anotado para acompanhar: se repetir em outras execuções, vira item de investigação separado e não da série de lint.
3. 2026-11-29, dado: um run de CI mostrava o passo "Run RBAC matrix E2E with rbac-permission-only on" que não estava no `ci.yml` do checkout. Causa: o checkout estava 5 commits atrás da `main`; o passo veio do commit `491ab133` (#589). Resolvido ao avançar a branch para a `main`.
4. 2026-11-29, ambiente: depois de adicionar o plugin `@nx/eslint/plugin` ao `nx.json` e rodar `nx reset`, `nx show project` ficou travado por vários minutos. Causa provável: o daemon do Nx recalculando o grafo (não confirmada). Com `NX_DAEMON=false` o mesmo comando responde em 7 a 8 s e o `lint` foi inferido nos 4 projetos. Pendência: confirmar no CI, onde o daemon já fica desligado, que a partida do Nx não muda de duração.
5. 2026-11-29, DESENHO (pego pela medição): o plano supunha `prettier --check` nos arquivos alterados. Medido: `prettier --list-different` em `apps/**/*.ts(x)` acusa 863 arquivos, 384 deles de produção (27 s para o repositório inteiro). Ou seja, o código existente não segue o Prettier e a verificação reprovaria quase todo PR que tocasse um arquivo antigo, que é exatamente o que se quer evitar (quebra de CI e diff de formatação em PR). Além disso, no Windows os arquivos ficam com fim de linha CRLF no disco e o Prettier reprova todos, a menos de `--end-of-line auto`; qualquer chamada local deve usar essa opção. Ação: D3 revisada acima e decisão pedida ao dono. Nenhum gate de Prettier foi criado. Resolvido pela decisão D3 (opção C, #607).
6. 2026-11-29, calibragem (efeito previsto): a formatação inflou 4 arquivos para acima de 500 linhas de código (seção 3.2) e subiu os avisos de função longa de 62 para 83, porque o Prettier quebra linhas mais largas que 80 colunas. Tratamento: 4 arquivos na lista de legado; a catraca da fase 4 deve usar os números pós-formatação (856 antes; 879 avisos mais 4 erros depois da formatação, 707 + 66 + 83 + 23; com os 4 arquivos no legado, 883 avisos e 0 erros), não os da fase 1.
7. 2026-11-29, ambiente (atualiza o incidente 2): `SetPasswordPage.test.tsx > AC-19` falhou de novo, com o mesmo estouro de 15 s, antes e depois da formatação. É reproduzível nesta máquina, não aleatório; o CI passa (28 de 30). Fica fora desta série: abrir issue própria se o dono quiser investigar.
8. 2026-11-29, processo (achado do QA no #609): o `WORKFLOW.md` exige que o título do PR comece com `DMTE-N` para entrar na fila, mas os merges recentes da `main` usam `#N: ...` e esta série ainda não tem um pai Multica com número `DMTE-N`. Os PRs #608 e #609 usam `#N: ...`. Decisão pendente do dono: criar o pai Multica da série e renomear os títulos, ou aceitar `#N:` como nos merges recentes. O enfileiramento (`dm_entrega`) deve checar esse gate. Resolvido em 2026-11-29 por decisão do dono: aceitar `#N: ...` como exceção registrada, sem pai Multica e sem renomear (D8). O `dm_entrega` reprovou o gate pelo contrato escrito (WORKFLOW.md linha 23, `.github/pull_request_template.md`, RELEASE.md linha 56) e só enfileirou depois dessa decisão. Efeito: o job `notify` do CD não acha o card do Multica; o `close-issues` fecha pela linha `Entrega:`, então o fechamento não é afetado.
9. 2026-11-29, dado (achado do QA no #609): a tabela do piloto trazia 1551 linhas para `tickets.service.ts`, número copiado de uma exploração feita 5 commits antes da `main` atual; o certo é 1554 (o apêndice, gerado pelo script, já estava certo). Corrigido aqui. Lição: valor copiado de exploração antiga vira stale; só valem números gerados por `medir_qualidade.py` ou por comando com data.
10. 2026-11-29, ambiente (achado do QA no #609): `pnpm exec nx test api --testPathPatterns=...` travou 5 minutos no ambiente do QA. No ambiente do autor o mesmo comando termina em 25 s (`NX_DAEMON` desligado/ausente). Causa provável: daemon do Nx (mesmo padrão do incidente 4). Se voltar a acontecer, registrar e usar `NX_DAEMON=false`.

## Apêndice: arquivos de produção acima de 500 linhas (2026-11-29)

Gerado por `python scripts/medir_qualidade.py .` (linhas brutas). É a lista de legado da fase 1. Histórico: os números são de antes da formatação do #608. A lista válida é a da seção 4.1.

- 2324 linhas: `apps/web/src/components/ds/EzEntityGrid.tsx`
- 2247 linhas: `apps/web/src/pages/OrganizationsPage.tsx`
- 1812 linhas: `apps/web/src/components/tickets/TicketWorklogs.tsx`
- 1554 linhas: `apps/api/src/tickets/tickets.service.ts`
- 1187 linhas: `apps/web/src/pages/SchedulePage.tsx`
- 1092 linhas: `apps/web/src/components/tickets/TicketKanban.tsx`
- 951 linhas: `apps/web/src/pages/ServiceDesksPage.tsx`
- 916 linhas: `apps/web/src/pages/DashboardPage.tsx`
- 913 linhas: `apps/web/src/pages/KnowledgePage.tsx`
- 892 linhas: `apps/web/src/pages/VaultPage.tsx`
- 833 linhas: `apps/web/src/components/contracts/ContractViews.tsx`
- 754 linhas: `apps/api/src/worklogs/worklogs.service.ts`
- 729 linhas: `apps/web/src/pages/ContractsPage.tsx`
- 693 linhas: `apps/api/src/reports/reports.service.ts`
- 667 linhas: `apps/web/src/components/ds/EzRichText.tsx`
- 646 linhas: `apps/web/src/components/tickets/TicketList.tsx`
- 639 linhas: `apps/web/src/pages/UsersPage.tsx`
- 629 linhas: `apps/web/src/pages/PermissionGroupsPage.tsx`
- 597 linhas: `apps/web/src/pages/DocsPage.tsx`
- 580 linhas: `apps/web/src/components/users/UserForm.tsx`
- 562 linhas: `apps/web/src/pages/TechnicalGroupsPage.tsx`
- 527 linhas: `apps/web/src/pages/MyAccountPage.tsx`
- 521 linhas: `apps/api/src/users/users.service.ts`
- 513 linhas: `apps/web/src/components/ds/EzEntityToolbar.tsx`
