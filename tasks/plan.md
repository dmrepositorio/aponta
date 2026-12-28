# Empresa comercial na abertura de chamado · #1051

[SPEC aprovada](../docs/delivery/specs/GH-1051.md) em `fd3eda91`, base `bbecd6b1`. Fluxo completo por impacto em autorização, isolamento e atribuição comercial. Divisão aprovada em 27/12/2026. Tarefas vinculadas à [issue principal](https://github.com/dmrepositorio/aponta/issues/1051) no GitHub Issues. Uma branch e um PR, em sequência.

A empresa escolhida precisa sobreviver à recarga e identificar o cliente em Apontamentos e GitHub. Gravar o campo já existente na criação evita um segundo pedido e um chamado parcialmente regularizado. Preservar solicitante, visibilidade, regras de cobrança, histórico e regularização posterior. Sem migração ou consulta nova de clientes.

## 1. #1054 · Autorizar a escolha comercial

AC-03, AC-05 e AC-07. Sem dependências. Registrar `ticket-commercial-organization-on-create` em `feature-flags.ts`, desligada, responsável alfredo, remoção até 31/03/2027. Usar `PermissionsService`, `DeskAccess` e os módulos já disponíveis em `TicketsModule`. Levar a decisão até `TicketOperationContext`, inclusive no clone transacional de `TicketsService`. Manter o novo campo fora do contrato público até a gravação segura da etapa 2.

Provar em teste de autorização que ADMIN legado e atendentes internos com `MANAGE_BILLING` podem escolher. No modo exclusivo exigir a permissão inclusive de ADMIN. Exigir ALL ou ASSIGNED e negar externos, NONE e ORGANIZATION, mesmo com permissão comercial. Sem autorização ou com a chave desligada impedir a consulta à empresa escolhida. Sem escolha preservar a abertura atual.

## 2. #1055 · Persistir somente o cliente da mesa efetiva

AC-01, AC-02, AC-03, AC-04, AC-05 e AC-07. Depende de 1. Primeiro reproduzir a divergência em `ticket-creation.spec.ts` verificando o valor gravado para ADMIN sem empresa. Em `create-ticket.dto.ts` aceitar `commercialOrganizationId` opcional, UUID válido. Em `ticket-creation.ts` aplicar a autorização da etapa 1 e preservar as regras de abertura. Resolver a mesa final após o catálogo. Validar `isDeskUsableBy`, cliente ativo e vínculo explícito na transação que grava o chamado. Proteger a leitura da mesa, empresa e vínculo contra mudanças concorrentes até a gravação.

Provar 201 e leitura posterior com o mesmo solicitante. Inverter a compatibilidade entre mesa inicial e final nas duas direções. Testar 403 por falta de autorização e 400 para nulo, vazio, UUID inválido, campos indevidos, empresa inativa, inexistente ou incompatível, inclusive mesa global. Para mesa fechada ou inacessível manter as restrições de abertura. Reproduzir retirada do vínculo e inativação concorrente. Em recusas conferir ausência de chamado e eventos, sem revelar dados de outro cliente.

**Conferência da API.** Antes de seguir, rodar os testes focados e integrar com PostgreSQL descartável via `scripts/e2e_isolated.sh`. Cobrir JWT e token pessoal nos dois modos de RBAC, leitura direta e lista por CLIENT e CLIENT_MASTER de outro cliente. Conferir o fluxo sem campo e a regressão DMTE-485. A empresa comercial nunca concede acesso.

## 3. #1056 · Distinguir filtro e atribuição no formulário

AC-01, AC-02 e AC-05, AC-06 e AC-07. Depende de 2. Em `CreateTicketPage.tsx` e `TicketForm.tsx` reaproveitar o seletor pesquisável do DS, a chave e as permissões efetivas de `/auth/me`. Enviar só o novo campo quando houver escolha comercial autorizada. Preservar o filtro por `organizationId` no catálogo. A mesa global continua disponível para filtragem sem atribuição. Se já houver intenção de atribuir, orientar a corrigir a mesa ou retirar explicitamente a escolha.

Em testes do formulário e da página conferir os dois caminhos, inclusive catálogo com cliente travado. Ao perder o vínculo, permitir corrigir a combinação no próprio fluxo sem passar pelo descarte de `requestLeaveForm`. Preservar título e descrição, sem reenvio automático. Verificar o payload quando a permissão ainda carrega, quando é revogada e com a chave desligada. Não omitir silenciosamente uma atribuição solicitada.

## 4. #1057 · Comprovar o resultado para o usuário

AC-01 a AC-07. Depende de 3. Em `apps/web-e2e/src`, testar abertura em branco por ADMIN sem empresa e via catálogo por atendente de B escolhendo A. Usar Playwright, login real de teste, dados fictícios e o banco isolado. Conferir POST, GET após recarga e banco. Confirmar cliente A em Apontamentos e na aba GitHub, simulando só a fronteira externa como em `scripts/e2e_github_offline.sh`. Sem criar recursos reais.

Conferir teclado, foco, mensagens e preservação do rascunho em 390 e 1440 px. Apresentar prévia para aceite visual. Desligar a chave no ambiente isolado e verificar a leitura do mesmo chamado, a recusa da atribuição explícita e a abertura antiga. Em caso de destino incorreto ou negativa inesperada, a reversão é desligar a chave sem reescrever registros. Ativação em produção depende de autorização separada.

## Conferência da entrega

Registrar por comportamento a falha por asserção e o sucesso com o mesmo comando em commits separados. Rodar `pnpm test:afetados`, `pnpm test:projeto`, `pnpm exec nx run-many -t typecheck --projects=api,web,web-e2e` e `pnpm build`. Anexar ao PR as evidências isoladas e exigir QA independente e os dois checks do CI no SHA final antes da fila.

---

# Autorização de issues por entrega · #1045

[SPEC aprovada](../docs/delivery/specs/GH-1045.md) em 26/12/2026, base `44d99053`. Fluxo completo. Divisão aprovada na [issue principal](https://github.com/dmrepositorio/aponta/issues/1045). Uma entrega, na ordem abaixo, cada etapa depende da anterior.

## 1. #1046 · Identificar e mostrar destinos permitidos

AC-01 a AC-04 e AC-06. Sem dependências. Em `apps/api/src/tickets`, fazer o cliente GitHub preservar os dados necessários para confirmar acesso, privacidade, atividade e Issues habilitado. Usar uma consulta por instalação por leitura, com paginação, evitando consultas repetidas por entrega. Validar o vínculo salvo com o cliente atual, a mesa, o chamado e o tipo. Registrar `github-issues-por-entrega` desligada por padrão em `feature-flags.ts`.

Separar a consulta externa da validação local em `github-destinations.ts` e `issue-delivery.ts`. Aplicar o resultado à leitura em `ticket-github-links.service.ts`, inclusive pendências, sem acrescentar destinos a `repositories`. Preservar o fluxo global se a consulta privada falhar.

Provar em `technical-destination.spec.ts` e `ticket-github-links.spec.ts` que privados novos e existentes aparecem apenas nas entregas válidas. Testar dois clientes, dois chamados do mesmo cliente, acesso revogado, tipo inativo, nomes ambíguos, metadados ausentes e flag desligada. Avançar quando nenhuma referência fora do escopo for revelada.

## 2. #1047 · Criar, vincular e recuperar sem duplicação

AC-01 a AC-04 e AC-06. Primeiro cobrir vínculo por URL e remoção local em `ticket-github-link-input.ts` e `ticket-github-links.service.ts`. Conferir a identidade da issue no GitHub. Recusar PRs disfarçados e alterações de entrega. Depois aplicar a mesma política à criação, reserva e retomada em `ticket-github-issues.service.ts` e `issue-reconciliation.ts`. Revalidar acesso e destino antes da operação e conferir o estado local sob bloqueio, mantendo chamadas externas fora da transação.

Provar nas suítes de links, issues e reconciliação que a troca de cliente após revisão impede o envio. Testar URL incorreta, acesso negado, concorrência, resposta perdida e falha local após sucesso remoto. Avançar com uma única publicação e um vínculo após recuperação, sem promover um destino privado a global.

## 3. #1048 · Usar a entrega na aba GitHub

AC-01, AC-05 e AC-06. Em `TicketGithub.tsx`, `TicketGithubIssue.tsx` e `githubReference.ts`, usar o par entrega e repositório para issues técnicas. Preservar a lista global para PRs e avulsos. Orientar quando faltar destino, selecionar uma opção única, pedir escolha entre várias e invalidar a revisão após edição. Usar o DS atual.

Provar em `TicketGithubDelivery.test.tsx` e `TicketGithub.test.tsx` os três estados, URL e criação com lista global vazia, edição após revisão e PR recusado. Conferir teclado e celular antes do aceite visual.

## 4. #1049 · Comprovar isolamento e documentar reversão

Todos os ACs. Em `scripts/e2e_github_offline.sh` e nas fixtures e no teste `ticket-github.spec.ts` de `apps/web-e2e`, retirar o privado da lista global de teste. Executar também com lista explicitamente vazia. Usar dois clientes sintéticos, PostgreSQL descartável, navegador e GitHub simulado. Conferir negativa entre clientes, recuperação sem duplicação e retorno ao comportamento anterior com a flag desligada. Atualizar `docs/delivery/runbooks/github-repositorios.md` com ativação, falhas e reversão. Não alterar produção.

## Verificação da entrega

Por comportamento, registrar RED por asserção e GREEN em commits separados. Antes do QA, executar `pnpm test:afetados`, `bash scripts/e2e_github_offline.sh`, `pnpm exec nx run-many -t typecheck --projects=api,web,web-e2e` e `pnpm build`. Suíte completa por `pnpm test:projeto`. Exigir QA independente e os dois checks do CI no SHA final antes da fila.

---

# Issues por entrega técnica · #1028

Plano para a etapa 3 da [SPEC #1022](../docs/delivery/specs/GH-1022.md), AC-04 e AC-05. Base `00b0ce5d`. Retomar o [PR #1021](https://github.com/dmrepositorio/aponta/pull/1021) de #1018 em `e5e41967`, com #1019 e #1020. Não publicar o fluxo anterior isoladamente.

O consultor deve identificar qual entrega receberá a issue, revisar o envio e recuperar uma associação incompleta. Sem GitHub Projects, mudanças de CI/CD dos destinos, publicação real de teste ou alteração no fluxo de PRs.

## Decisão de produto

Em chamados com entregas técnicas: exigir uma entrega nas novas issues, inclusive por URL. Selecionar automaticamente a única opção compatível, pedir escolha entre várias e orientar a configurar o repositório quando faltar destino. Nunca reatribuir vínculos antigos. Preservar o fluxo avulso em chamados sem entregas.

## Execução, em ordem

1. Reconciliar a base do PR. Resolver divergências no schema Prisma, registro de flags, serviço de vínculos, módulo de chamados, aba GitHub e testes. Manter as duas abas e a confirmação de criação de repositório. Provar que as migrações coexistem e que a criação de issues segue desligada por padrão.
2. AC-04 · Associação manual. Acrescentar referência opcional de entrega nos vínculos e nas tentativas, preservando a unicidade por chamado, repositório e número. Aceitar `deliveryId` no POST de github-links. Revalidar destino no servidor, verificar o tipo e a identidade da issue no GitHub. Rejeitar divergência antes de gravar. Não permitir apagar ou trocar silenciosamente uma entrega com associações ativas.
3. AC-05 · Criação e recuperação. Estender a tentativa de #1018 com a entrega, vinculando a confirmação a usuário, chamado, destino e texto revisado. Reservar antes do envio. Persistir o número antes do vínculo. Na retomada, repetir apenas o vínculo local após nova validação. Resultado externo incerto exige conferência, nunca reenvio automático.
4. AC-04 e AC-05 · Interface e aceite. Em “Issues e PRs”, mostrar entrega e repositório, exigir revisão de título e descrição inicialmente vazios e invalidar a confirmação a cada edição. Distinguir “Vínculo pendente” de “Vinculada” e oferecer “Retomar vínculo” após reabrir. Não concluir o chamado. Conferir teclado e celular.

## Provas e limites

- Todas as escritas exigem usuário autorizado, acesso à mesa e ao chamado, cliente correto e destino ativo da instalação. Manter a lista permitida de #1018 como restrição adicional. Revalidar o estado local na gravação depois da consulta externa. Nenhuma chamada externa dentro da transação.
- AC-04 · Cobrir API direta sem entrega, outra mesa ou cliente, repositório alterado, indisponibilidade, PR apresentado como issue, duplicidade, mais de uma entrega, vínculos anteriores e chamado avulso. Não inferir destino por nome sozinho.
- AC-05 · Cobrir edição e cancelamento sem envio, autorização revogada, concorrência, resposta incerta e falha local após sucesso externo. Com GitHub simulado e banco isolado, provar uma publicação e um vínculo após retomar. Não preencher o texto com dados do chamado.
- TDD por fatia. Rodar testes focados, E2E isolado, typecheck, build e suíte do projeto. QA independente no novo SHA e CI antes da fila. Desligar a criação deve preservar histórico e vínculos existentes.

---

# Criação de repositório privado por modelo · #1032

[Entrega #1032](https://github.com/dmrepositorio/aponta/issues/1032) da [SPEC #1022](https://github.com/dmrepositorio/aponta/issues/1022), [AC-11 a AC-15](../docs/delivery/specs/GH-1022.md). Base 08417940, especificação 81e46697. Fluxo completo. #1025 e #1030 publicados. O vínculo de issues pertence à #1028.

O consultor autorizado deve conseguir reutilizar um destino ou confirmar sua criação privada uma única vez. Uma falha mantém o chamado utilizável. O catálogo continua restrito ao ADMIN autorizado. Sem GitHub Projects, configuração de CI/CD dos destinos ou recursos reais nos testes.

## Contratos e decisões

- Preservar `POST /tickets/:id/technical-deliveries/:deliveryId/destination`. Uma lista vazia só permite criar se a instalação estiver autorizada para uma consulta completa da organização. Acesso parcial, erro, vínculo obsoleto ou paginação incompleta exigem nova consulta ou escolha explícita.
- Sob a mesma entrega, `POST /repository/preview` aceita apenas `{}`. Retorna organização, nome, modelo, visibilidade privada e `confirmationId` opaco, temporário, vinculado ao usuário, cliente, mesa, entrega e dados exibidos. O servidor calcula o nome e valida o modelo. Exigir o mesmo escopo na confirmação. Respostas com `Cache-Control: private, no-store`.
- `POST /repository/confirm` aceita somente `{confirmationId}`. A API devolve 200 para vínculo concluído, 202 para tentativa pendente de reconciliação, 400 para entrada inválida, 403 para permissão insuficiente, 404 para recurso fora do escopo, 409 para prévia obsoleta e 503 para indisponibilidade antes do envio. Repetir a confirmação só pode consultar ou retomar uma tentativa já registrada.
- Revalidar as duas permissões com `PermissionsService.getEffectivePermissions` e o escopo com `TicketGithubLinksService.management`. O guard legado pode liberar ADMIN e `hasPermission` aceita qualquer chave fornecida. Preservar o comportamento global. Validar o cliente comercial, a entrega e a seção GitHub da mesa também ao gravar o vínculo.
- Proposta de flag `github-criar-repositorios` desligada, com responsável alfredo e remoção até 2027-03-31, seguindo a flag de destinos. Depende da consulta habilitada. Desligá-la interrompe novas escritas e preserva o histórico, os vínculos e a consulta anterior. Validar o acesso da instalação e a autorização de escrita separadamente antes de qualquer ativação.
- A unicidade atual por chamado não cobre dois chamados do mesmo cliente. Usar uma reserva durável por organização GitHub e nome normalizados. Manter a prévia separada da reserva de envio para que cancelar não bloqueie outro consultor. Nunca manter transação aberta durante a chamada externa.

## Ordem aprovada no GitHub Issues

Acompanhar em #1032. As cinco subtarefas estão vinculadas à #1022 com dependências nativas. Executar em série na branch da entrega, com uma falha por asserção antes de cada mudança.

1. **[T1 · #1035](https://github.com/dmrepositorio/aponta/issues/1035) · Autorizar a criação (AC-13 e AC-15, pequena).** Depende de #1030. Registrar `CREATE_GITHUB_REPOSITORIES` no catálogo técnico e em `GROUP_ONLY_KEYS`, sem concessão automática. Registrar a flag em `feature-flags.ts`. Testar ambos os modos de RBAC, cada permissão ausente inclusive `MANAGE_JIRA_GITHUB_ISSUES`, ADMIN sem concessão, cliente externo, outra mesa e flag desligada. Esperar recusa antes de expor o modelo.
2. **[T2 · #1036](https://github.com/dmrepositorio/aponta/issues/1036) · Gerar a prévia (AC-11 a AC-13, média).** Após T1. Reusar `github-destinations.ts`, `technical-repository.ts` e o escopo de `technical-deliveries.service.ts`. Expor a prévia no controlador da entrega. Testar zero, um e vários candidatos, erro, instalação parcial, tipo inativo, acrônimo alterado e modelo ausente, inacessível, arquivado ou de outra organização. Conferir zero chamadas de criação e a orientação ao administrador.
3. **[T3 · #1037](https://github.com/dmrepositorio/aponta/issues/1037) · Reservar o destino (AC-14, média).** Após T2. Migração aditiva em `apps/api/prisma` e serviço de reserva em `apps/api/src/tickets`. Registrar autor, cliente, entrega, destino, estado e referência remota quando disponível. Provar em PostgreSQL descartável que dois chamados disputando o mesmo nome obtêm uma única autorização de envio. Cancelamento antes de confirmar não reserva o nome.
4. **[T4 · #1038](https://github.com/dmrepositorio/aponta/issues/1038) · Confirmar e reconciliar (AC-12 a AC-14, média).** Após T3. Separar o cliente de escrita do `github-destination-client.ts`. Revalidar autorização, modelo e candidatos antes da criação privada. Se surgir candidato, voltar à resolução. Conferir identidade, organização, nome e privacidade antes de associar via `TicketGithubLinksService.write`. Simular revogação, duplo clique, timeout e falha de gravação local. Bloquear reenvio incerto, reconciliar por consulta e nunca associar outra empresa ou destino divergente.
5. **[T5 · #1039](https://github.com/dmrepositorio/aponta/issues/1039) · Confirmar na aba GitHub (AC-11 a AC-15, média).** Após T4. Em `TechnicalDestination.tsx` e `TechnicalDeliveries.tsx`, substituir o atalho manual quando a função estiver ativa. Usar o diálogo do DS com nome, organização, modelo somente leitura e visibilidade privada. Exercitar cancelamento, teclado, nova consulta, recuperação e recarga em 390 e 1440 px. Validar a experiência antiga com a flag desligada.

## Verificação e entrega

- [ ] T1–T2. Testes focados da API, permissões nos dois modos, prévia sem escrita e revisão do contrato.
- [ ] T3–T4. Estender `apps/web-e2e/destinations-offline.cjs` e `apps/web-e2e/src/technical-deliveries.spec.ts`. Executar `scripts/e2e_destinations_offline.sh` com banco isolado. Contar zero criações indevidas, uma sob concorrência e nenhuma adicional na retomada. Confirmar o vínculo persistido.
- [ ] T5. Cobrir `TechnicalDestination.test.tsx` e `TicketGithub.test.tsx`. Apresentar prévia com dados sintéticos e validar teclado, celular e desktop.
- [ ] Em cada etapa, registrar RED e GREEN e rodar `pnpm test:afetados`. Antes do QA, executar `pnpm exec nx run-many -t typecheck build -p api web web-e2e` e `pnpm test:projeto`. Revisão independente no SHA final, CI e fila nativa. A publicação não ativa a escrita.

## Ajuste aprovado no PR #1040 · AC-16

Na mesma entrega #1032, estender a prévia da #1036 e a confirmação da #1038. Recalcular o nome no servidor, invalidar a prévia anterior e reservar o nome aprovado junto com a atualização da entrega. Na #1039, reusar o campo do DS com prefixo e acrônimo fixos. Validar conflito, cancelamento, confirmação antiga e recarga por testes focados e E2E isolado. Solicitar novo parecer sobre o commit final.
