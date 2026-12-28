# Empresa comercial na abertura de chamados

A [SPEC #1051](../specs/GH-1051.md) cobre a abertura em branco e pelo catálogo.
A empresa comercial define o cliente do chamado. O usuário autenticado continua sendo o solicitante.

## Antes da ativação

1. Confirme a autorização do responsável e a versão publicada da API e da interface.
2. Execute `bash scripts/e2e_commercial_opening.sh --retries=0` no ambiente isolado. Confira a persistência após recarga, a separação entre empresas e a recusa de escolhas incompatíveis com a mesa.
3. Registre o valor anterior da chave e confira se há uma única definição após a alteração. Preserve as demais configurações.

## Ativação e conferência

Defina `FEATURE_TICKET_COMMERCIAL_ORGANIZATION_ON_CREATE=true` no arquivo de ambiente da API de produção, fora do Git. O padrão no código permanece desligado. O processo lê as variáveis recebidas na inicialização. Aguarde o [CD pela fila](../RELEASE.md) atualizar os serviços.

- Confira HTTP 200 em `/api/health`, o commit publicado em `/api/version` e `/version.json` e o valor booleano `true` de `ticket-commercial-organization-on-create` em `GET /api/feature-flags`.
- Recarregue a página de novo chamado. Para um usuário interno autorizado, a escolha deve indicar “Define a empresa comercial deste chamado.” A mesa efetiva precisa estar vinculada à empresa ativa. Não grave chamados fictícios em produção.
- No modo legado, o administrador tem acesso e atendentes precisam de `MANAGE_BILLING`. No modo exclusivo, essa permissão também é exigida do administrador. A atribuição exige escopo interno de mesas. Clientes e usuários sem autorização não recebem a opção de atribuição.

## Reversão

Se a seleção for atribuída ao cliente errado ou houver falha de autorização, defina a variável como `false` e aplique pelo mesmo fluxo de publicação. Confirme o valor `false` na API e recarregue a interface. A seleção volta a servir apenas de filtro. A reversão preserva os vínculos já gravados. Encaminhe eventuais divergências para análise individual.
