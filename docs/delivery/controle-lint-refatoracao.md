# Controle: lint, hook e gate de CI medidos, com refatoração dos arquivos grandes

SPEC: #598. Sub-issues: #599 (fase 0), #600 (1), #601 (2), #602 a #605 (3a a 3d), #606 (4).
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
| `apps/api/src/tickets/tickets.service.ts` | 1551 | `tickets.service.spec.ts` (2791 linhas) | 130 (a exploração anterior contou 119; confirmar) |

Cobertura por arquivo antes da refatoração: ainda não medida; é a primeira tarefa da fase 3 de cada arquivo.

## 3. Registro por fase

| Fase | Issue | Status | Planejado | Medido | O que deu certo | O que deu errado (causa) |
|---|---|---|---|---|---|---|
| 0 Baseline e controle | #599 | em andamento | arquivo de controle, `medir_qualidade.py`, baseline | baseline acima | script com 7 testes (falharam por asserção antes), números batem com a exploração (501, 24, 13) | ver incidentes 1 e 2 (ambiente) |
| 1 ESLint local | #600 | pendente | | | | |
| 2 Hook do Claude | #601 | pendente | | | | |
| 3 Piloto (3a a 3d) | #602 a #605 | pendente | | | | |
| 4 Gate no CI | #606 | pendente | | | | |

## 4. Registro por refatoração

| Arquivo | Linhas antes | Linhas depois | Casos antes/depois | Cobertura antes/depois | Linhas +/- do PR | Rodadas de revisão | Tempo até merge | CI | Avisos de lint antes/depois | O que deu errado |
|---|---|---|---|---|---|---|---|---|---|---|
| MyAccountPage.tsx | 527 | | | | | | | | | |
| users.service.ts | 521 | | | | | | | | | |
| EzEntityToolbar.tsx | 513 | | | | | | | | | |
| tickets.service.ts | 1551 | | | | | | | | | |

Os outros 20 arquivos do apêndice entram aqui depois do checkpoint da fase 3, um por entrega.

## 5. Matriz de verificações (anti-duplicação)

Regra: cada verificação tem uma configuração única; onde roda é só o lugar de execução.

| Regra | Configuração única | Hook do Claude | CI | Hoje |
|---|---|---|---|---|
| Arquivo com menos de 500 linhas | `eslint.config.mjs` (`max-lines`) | sim (fase 2) | sim (fase 4, catraca) | nenhuma |
| Nomes genéricos proibidos | `eslint.config.mjs` (`id-denylist`) | sim (fase 2) | sim (fase 4) | nenhuma |
| Função pequena e complexidade | `eslint.config.mjs` (`max-lines-per-function`, `complexity`) | aviso | catraca | nenhuma |
| Formatação | `.prettierrc` | `prettier --check` no arquivo editado | `prettier --check` só nos arquivos alterados | nenhuma |
| Comentário de porquê preservado | revisão humana e do QA (não automatizável) | não | não | `CLAUDE.md` |
| Teste com um comando | `CLAUDE.md` e `nx test` | não | já roda | CI |

## 6. Decisões e incidentes

### Decisões
- 2026-11-29, D1: o hook fica em `.claude/settings.json`, versionado com `git add -f`, porque `.claude/` está em `.git/info/exclude` (regra local) e nada dentro dele é rastreado.
- 2026-11-29, D2: Husky e lint-staged ficam fora; reavaliar na fase 5 só com dados de commits que furaram o CI.
- 2026-11-29, D3: nada de `prettier --write` global; o Prettier é verificado só nos arquivos alterados, para não gerar diff em massa nem conflito com PRs abertos.
- 2026-11-29, D4: o gate de CI entra como passo dentro do job existente, nunca como job novo, para não mudar o nome do check exigido pelo ruleset.

### Incidentes
1. 2026-11-29, ambiente: o `typecheck` local do web falhava com `Cannot find type definition file for 'CuBOWa5b'`. Causa: dois diretórios temporários (`node_modules/@types/Cu9erKOg` e `CuBOWa5b`, cópias de `@types/nodemailer` e `@types/bcryptjs`) deixados por uma instalação interrompida em 2026-11-28 19:49; os pacotes reais continuavam instalados. Ação: removidos só esses dois diretórios. Duas medições anteriores (119 s e 36 s) saíram com código 130 e foram descartadas; a medição de 44 s é a válida. Categoria: ambiente. Não afeta o CI, que instala do zero.
2. 2026-11-29, ambiente ou instável (causa ainda não confirmada): `SetPasswordPage.test.tsx > AC-19` estourou o limite de 15 s localmente, sem nenhuma mudança de código. Anotado para acompanhar: se repetir em outras execuções, vira item de investigação separado e não da série de lint.
3. 2026-11-29, dado: um run de CI mostrava o passo "Run RBAC matrix E2E with rbac-permission-only on" que não estava no `ci.yml` do checkout. Causa: o checkout estava 5 commits atrás da `main`; o passo veio do commit `491ab133` (#589). Resolvido ao avançar a branch para a `main`.

## Apêndice: arquivos de produção acima de 500 linhas (2026-11-29)

Gerado por `python scripts/medir_qualidade.py .` (linhas brutas). É a lista de legado da fase 1; só encolhe.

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
