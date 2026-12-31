# #929 · Receber respostas IMAP uma única vez

[Especificação aprovada](../docs/delivery/specs/GH-929.md) · [Issue principal](https://github.com/dmrepositorio/aponta/issues/929) · base `10a65b368ca875877630dd61e62fe44798ec52d5`. Fluxo completo, uma branch `fix/929-imap` e um PR. A divisão, os descartes e a migração foram aprovados. Executar na ordem das dependências nativas. Manter a configuração existente, sem ativação em produção, mudança de interface, SMTP ou importação histórica.

## 1. [#1101](https://github.com/dmrepositorio/aponta/issues/1101) · Concluir o lote e receber o próximo

AC-01 e AC-02. Sem dependência anterior. Em `apps/api/src/mail/imap.service.ts`, abrir um cliente por ciclo e manter a exclusão local até o fim do encerramento. Processar por UID, concluindo cada leitura antes de outro comando. Evitar tanto o bloqueio de STORE durante FETCH quanto carregar todos os corpos na memória. Liberar recursos também em erro e caixa vazia.

**Primeira prova.** Em `imap.service.spec.ts`, exigir que a resposta válida após mensagem sem protocolo seja processada no mesmo ciclo. Inverter a ordem, simular encerramento lento e verificar nova sessão após caixa vazia ou desconexão. Exigir zero conexões se desligado ou incompleto. Conferir a sequência de comandos e os UIDs em loopback na etapa 3.

## 2. [#1102](https://github.com/dmrepositorio/aponta/issues/1102) · Gravar antes de confirmar

AC-01, AC-03, AC-04 e AC-05. Depende de #1101. Aguardar resultado explícito de `mail.inbound.received` e propagar falhas do consumidor. Marcar como lida apenas a criação confirmada, duplicata comprovada ou descarte definitivo de AC-03. Sem consumidor, resultado indefinido ou erro transitório, deixar pendente e prosseguir se conectado.

**Persistência.** A marca de leitura pode falhar após o commit. O identificador público do comentário não identifica a entrega IMAP. Criar migração Prisma aditiva para recibo privado único por identidade estável da caixa, UIDVALIDITY e UID. Evitar credenciais, dados pessoais e conteúdo no recibo. Reservar a chave por inserção com conflito ignorado na mesma transação de `CommentsService.withTransaction`. Se inserida, usar `create` com a visibilidade original e despachar efeitos somente após commit. Falha ou recusa de acesso deve reverter a reserva. Conflito com recibo confirmado dispensa nova criação e evento. A garantia cobre a mesma entrega, não reenvios com outro UID.

**Prova.** Em `mail-inbound.listener.spec.ts` e testes de comentários, atrasar ou falhar a escrita e exigir ausência de marca prematura. Usar PostgreSQL isolado para conferir migração, rollback, concorrência, reinício após falha de marca, duas caixas e mudança de UIDVALIDITY. Contar um comentário e um evento por criação. Verificar negação entre solicitantes e empresas e escopo sem acesso. Conferir que logs, eventos, API e notificações preservam privacidade.

## 3. [#1103](https://github.com/dmrepositorio/aponta/issues/1103) · Repetir UT-ATE-09 como usuário

AC-01 a AC-05. Depende de #1102. Exercitar ImapFlow e parser reais em loopback com PostgreSQL isolado e dados sintéticos. Repetir ambas as ordens, descartes, falha transitória, repetição e nova resposta no ciclo seguinte. Comparar flags IMAP, banco, eventos e notificações com a comunicação no Chromium como cliente e atendente após recarga. Cada resposta permitida deve aparecer uma única vez, pública, sem citação. Verificar que a tentativa sem acesso não revelou o chamado. Registrar as evidências sanitizadas na #929 e na #815.

## Verificação e reversão

Em cada etapa de comportamento, registrar comando, asserção RED e GREEN em commits separados. Executar Jest focado e `pnpm test:afetados`. Rodar E2E por `scripts/e2e_isolated.sh`, typecheck, build e `pnpm test:projeto`. Exigir QA independente e ambos os checks no SHA final. Acompanhar merge pela fila e publicação pelo CD.

Se houver bloqueio, duplicação ou exposição, interromper o leitor pela configuração existente. Preservar caixa, comentários e recibos. Reverter a versão pelo fluxo do projeto e reconciliar pendências antes da retomada, pois a versão anterior desconhece os recibos.
