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
