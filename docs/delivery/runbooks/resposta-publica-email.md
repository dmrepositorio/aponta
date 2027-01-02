# Resposta pública por e-mail em produção

A [especificação #901](../specs/GH-901.md) trata das respostas públicas da equipe ao solicitante. A [ativação #1111](https://github.com/dmrepositorio/aponta/issues/1111) usa a configuração da API e o [CD automático após a fila](../RELEASE.md). A chave no código começa desligada.

## Ativar o modelo de envio

1. Registre a versão pública em `/api/version` e `/version.json` e os valores de `/api/feature-flags`. Verifique a origem pública do botão e a autenticação SMTP com TLS. Uma autenticação bem-sucedida não confirma entrega na caixa de destino.
2. Execute `node scripts/email-roundtrip.cjs` em desenvolvimento. A prova usa SMTP e IMAP locais, Chromium e banco descartável. Confira o destinatário, a marca, o link para Comunicação, a privacidade da nota interna e a resposta com assunto alterado.
3. Configure uma única entrada `FEATURE_PUBLIC_REPLY_EMAIL=true` no `.env` da API na VPS, fora do Git. Preserve as outras entradas e as permissões. Aplique pelo CD. Apenas editar o arquivo não altera os processos em execução.
4. Confirme sucesso do CD, saúde em `/api/health`, o mesmo commit nos dois endpoints de versão e `public-reply-email=true` nas flags públicas. Compare as demais chaves com a leitura inicial.

Com IMAP desativado, o aviso orienta a continuar pelo botão **Ver chamado**. A chave não habilita a leitura da caixa. O modelo se aplica às novas respostas públicas elegíveis, sem reenvio do histórico.

## Habilitar a captura de respostas

Confirme com o responsável uma caixa dedicada e revise as mensagens não lidas antes de ativar o leitor. Ele consulta a INBOX e pode marcar como lidas inclusive mensagens ignoradas. O usuário de envio SMTP pode não corresponder a uma caixa adequada.

Configure `IMAP_HOST`, `IMAP_PORT`, `IMAP_USER`, `IMAP_PASS` e `IMAP_SECURE=true` no ambiente privado da API. Use TLS e valide o acesso à caixa sem alterar mensagens. Se o usuário não for um endereço de retorno ou houver alias, configure `SMTP_REPLY_TO` e confirme que o endereço entrega nessa caixa. Credenciais ficam fora de issues, logs e conversas.

Com a caixa e o roteamento confirmados, aplique `IMAP_ENABLED=true` pelo mesmo fluxo. Valide o provedor com um destinatário de teste autorizado. Confira se a resposta chega uma vez ao chamado certo, sem a citação e sem eco ao cliente. O teste local não valida o provedor externo.

O cliente pode clicar em **Responder** e editar o assunto. O Aponta usa `In-Reply-To` e `References` para localizar o comentário público. Sem referência reconhecida ainda pode usar o protocolo no assunto. Sem ambos, ou com referências conflitantes, a resposta não é associada. A associação não concede permissão para comentar.

## Reverter

Para interromper a leitura, configure `IMAP_ENABLED=false`. Para restaurar o aviso anterior, configure `FEATURE_PUBLIC_REPLY_EMAIL=false`. Os controles são independentes. Aplique pelo CD e confira saúde, versões e flags. Preserve os recibos de importação e os comentários. A reversão não recupera mensagens enviadas nem desfaz marcações de leitura.

## Caixa de envio usada também para retorno

Na [ativação compartilhada](../specs/GH-1113.md), confira que o mesmo servidor e usuário SMTP recebem mensagens por IMAP com TLS e que o usuário é o endereço de resposta. Consulte a INBOX em modo somente leitura. Registre a geração UIDVALIDITY e o próximo UID (UIDNEXT) no momento do corte. Não marque o acervo como lido.

No ambiente da API, use `IMAP_USE_SMTP_CREDENTIALS=true`, `IMAP_UIDVALIDITY` com a geração e `IMAP_START_UID` com o UIDNEXT obtido. Configure `IMAP_PORT=993` e `IMAP_ENABLED=true`. Não duplique a senha. Nesse modo o leitor usa o host, o usuário e a senha SMTP, exige TLS e orienta a resposta ao próprio usuário SMTP. O modo separado permanece disponível com a opção compartilhada desligada.

Preserve o marco nos próximos deploys. O leitor ignora UIDs menores que o marco. Mensagens novas ignoradas pelo Aponta ainda podem ser marcadas como lidas. Se a geração mudar, o leitor para antes da busca. Desative a leitura, confira as pendências com o responsável e determine um novo marco na geração atual antes de reativar. Não avance o marco automaticamente.
