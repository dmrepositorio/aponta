# Aponta: instruções para o Claude

Leia `AGENTS.md` (fluxo de entrega, TDD, DS, CI, merge queue). Este arquivo acrescenta as regras de código que valem para todo agente que escreve neste repositório.

## Regras de Clean Code (para agentes)

Um agente lê código muito bem, mas não tem o contexto que você tem. Estas regras existem para caber numa única leitura e para não obrigar ninguém a adivinhar.

1. **Arquivos com menos de 500 linhas; funções pequenas.** Uma unidade de sentido deve caber numa única leitura, entendida com atenção total. Separe por responsabilidade. Arquivo que passa de 500 linhas precisa de refatoração, seguindo estas mesmas regras (nomes específicos, comentários de porquê preservados, teste rodando com um comando). Código novo nunca nasce acima do limite. Uma refatoração de arquivo já grande não se mistura com a entrega de outro comportamento: ela é uma entrega própria (issue, `/spec` → `/plan`, sem mudar comportamento), com os testes existentes verdes antes e depois. Lições do piloto (#602 a #605, registro no controle de qualidade):
   - **Escolha o corte pelo formato do arquivo.** Tela ou componente divide por aba ou parte visual; o estado que hoje sobrevive à troca de aba (ordenação, filtro) fica no pai e desce por props, porque a aba desmonta ao sair e um `useState` dentro dela voltaria ao padrão (`ReportsPage.tsx`, #633). Num service com pouco código fora dos métodos, separar só o que não guarda estado (tipos, mapeadores, consultas) basta. Num service que é quase só métodos longos, isso não chega a menos de 500 linhas: a classe vira fachada (mesmo construtor, injeção e assinaturas públicas) e cada operação vai para uma função num arquivo próprio, recebendo um contexto montado no construtor (`tickets.service.ts`, #605). Se um método sozinho passa do limite, os blocos dele que não dependem do resto viram funções: a faixa original sem alteração de texto, mais um `return` com as variáveis que o método usa depois, chamadas na mesma ordem para as consultas ao banco não mudarem de sequência (`reports.service.ts`, #627). Um arquivo de dados (catálogo, lista) divide por bloco, e a lista exportada é montada espalhando os blocos na ordem original; os tipos que os blocos usam vão para um arquivo próprio, reexportados pelo caminho antigo, porque um bloco que importa do arquivo que o importa recebe o `enum` ainda indefinido (`permission-catalog.ts`, #629).
   - **Antes de cortar, procure os testes que dependem da forma do código.** São os que leem o arquivo pelo caminho e exigem um texto, e os que chamam membro privado (`service['nome']`, `(service as any).nome`, às vezes quebrado em várias linhas). Busque também o nome da classe nas specs de injeção (`moduleRef.get(...)`): algumas listam várias classes num `it.each` e leem o membro pelo nome vindo de uma tabela (`service[field]`), que a busca por `['nome']` não acha (`scope-injection.rbac-2e1` e `2e2`, #623). Na dúvida, todo parâmetro do construtor que já era propriedade continua propriedade. Mantenha o membro na fachada ou aponte o teste para o arquivo novo sem afrouxá-lo, e declare o desvio no PR.
   - **Teste de caracterização passa de primeira, então não prova nada sozinho.** Teste novo que descreve o comportamento atual exige prova por mutação: altere o código de produção (uma condição, um valor) e mostre que algum teste cai. Mutante que sobrevive é lacuna, que ganha caso novo, ou é equivalente, e então é registrado com o motivo.
   - **Meça com comando, não copie número.** Linhas por `python scripts/medir_qualidade.py .` (linhas brutas, a régua desta regra), cobertura com `--coverageReporters=json-summary` antes e depois na mesma máquina, e o `nx typecheck` como gate: ele pega o que o ESLint sem regra type-aware deixa passar.
2. **Nomes únicos e fáceis de buscar.** Evite nomes genéricos (`dados`, `data`, `processar`, `handle`, `utils`, `helper`, `manager`). Um nome específico devolve poucos resultados na busca; um genérico devolve dezenas e força a leitura de cada um. Prefira o nome do conceito do domínio (use o `GLOSSARY.md` quando existir), e confira com uma busca se o nome já não está em uso para outra coisa.
3. **Comentários que dizem o porquê.** Não comente o que o código faz. Comente o que o código não consegue dizer: por que o caminho é estranho, qual bug motivou a linha (cite a issue `#N`), qual restrição de negócio, de RBAC/tenant ou de integração (Sankhya) força aquela ordem. Toda decisão não óbvia leva um comentário de porquê. Ao refatorar, mantenha os comentários que você mesmo escreveu (e os já existentes): mova-os junto com o código a que se referem e nunca os apague só para "limpar". Eles guardam o contexto que o código não mostra.
4. **Testes que o agente roda sozinho.** Um comando, sem configuração manual, com saída previsível. Todo teste novo deve rodar com um comando, sem depender de estado local, segredos ou passos manuais. O repositório usa Nx com pnpm:
   - API (Jest), um arquivo: `pnpm exec nx test api --testPathPatterns=<trecho-do-nome>` (ou `--testFile=<arquivo>.spec.ts`).
   - Web (Vitest): `pnpm exec nx test web`.
   - Tudo: `pnpm test` (`nx run-many -t test`); build: `pnpm build`.
   - E2E local: `scripts/e2e_isolated.sh` (banco e portas próprios por execução). Se o teste exige preparo manual, automatize o preparo antes de entregar.

Estas regras convivem com as de `AGENTS.md`: o teste que descreve o comportamento falha por asserção antes da implementação, e nunca se enfraquece, pula ou apaga um teste para chegar ao verde.

## Worktrees e link simbólico

Por padrão não se cria worktree (`AGENTS.md`): trabalha-se na pasta do projeto, uma branch por entrega. Quando o humano pedir worktrees, vale:

- Cada worktree **não reinstala pacotes**: o `node_modules` (e qualquer outro diretório pesado reaproveitável) é vinculado por **link simbólico** ao do checkout principal. Exemplo: `ln -s <checkout-principal>/node_modules <worktree>/node_modules`.
- O link simbólico nunca entra no commit; confira o `.gitignore` antes de `git add`.
- Ao remover a worktree, remova o link primeiro (`rm <worktree>/node_modules`, sem `-r`) para não apagar o `node_modules` do checkout principal.

## Controle de qualidade medido

Lint, hook e gate de CI estão sendo introduzidos aos poucos (SPEC #598). O que foi medido, os limites de tempo, os critérios de parada e os incidentes ficam em `docs/delivery/controle-lint-refatoracao.md`. Todo PR dessa série atualiza esse arquivo; refatoração de arquivo grande registra ali linhas, casos de teste e cobertura antes e depois. `python scripts/medir_qualidade.py .` reproduz os números do código.

O hook `PostToolUse` (`.claude/settings.json`, `scripts/hooks/pos-edicao.mjs`) confere cada arquivo de `apps/**/*.ts(x)` que você edita: erro do ESLint bloqueia e você corrige; aviso e formatação só informam (corrija se o arquivo é seu, não mexa no legado fora do escopo da entrega). Para desligar: `APONTA_HOOKS=off` no ambiente que lança o `claude`.

No CI (fase 4, #606), o job `Typecheck, unit tests, build` reprova por erro do ESLint, por aviso acima da catraca e por `.ts(x)` alterado fora do Prettier. A catraca fica em `scripts/gate/catraca-lint.json`, com o número de avisos por regra, que só cai. Rode `node scripts/gate/catraca-lint.mjs` antes do PR. Se a sua entrega tirou avisos, baixe a catraca no mesmo PR com `--atualizar`. O CI não reprova por isso, só lembra, mas a folga não baixada fica para outro PR gastar. Nunca suba o número para passar: corrija o aviso novo.
