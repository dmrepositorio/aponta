# #903 · Comunicação pública no próprio chamado

[Especificação aprovada](../docs/delivery/specs/GH-903.md) · [GitHub](https://github.com/dmrepositorio/aponta/issues/903). Fluxo completo por envolver autorização e isolamento de clientes. Base `49f7bf681e87c2cb81050141f058e0f0649af0f7`, branch `fix/903-leitura`, uma entrega com dois tickets sequenciais.

## 1. [#1105](https://github.com/dmrepositorio/aponta/issues/1105) · Leitura pública pela API

AC-01 a AC-04. Sem dependência anterior. Primeiro demonstrar com Jest a recusa indevida no GET de comentários do chamado próprio. Manter JWT e separar a autorização do GET da autorização do POST. Reaproveitar o contrato de `CommentsService.findByTicket` e as máscaras existentes.

A permissão de comunicação interna dá acesso adicional. O Cliente Master também tem acesso ao portal e leitura própria. Para a nova concessão exigir simultaneamente as duas permissões, escopo restrito ao próprio solicitante e correspondência de solicitante na consulta. Filtrar notas internas no banco antes de carregar anexos e autores. Preservar permissões explícitas e os grupos existentes.

Provar nos dois modos a lista pública ordenada, a lista vazia, os dados protegidos ausentes, 401 sem autenticação, 403 sem permissão e 404 indistinguível para ID inexistente e chamado alheio dentro e fora da empresa. Preservar as negativas de POST, a matriz de equipe e Master e o teste IMAP, ajustando apenas as expectativas afetadas pela concessão. Sem mudança no envio (#904).

## 2. [#1106](https://github.com/dmrepositorio/aponta/issues/1106) · Reteste de usuário

AC-01 a AC-05. Depende da implementação e dos testes da #1105. Usar PostgreSQL isolado e Chromium via `scripts/e2e_isolated.sh`, com a matriz RBAC e a jornada nos modos padrão e `E2E_RBAC_PERMISSION_ONLY=1`. Conferir a requisição e a tela com dados sintéticos de comentário público, nota interna e anexos distintos. O Cliente padrão sem concessão adicional vê somente Informações gerais e Comunicação na mesa do roteiro #813. Após recarga, a resposta aparece uma vez, sem nota, anexo privado ou erro. Verificar também o estado vazio.

Registrar as evidências na #903 e na #813. Executar testes afetados, `pnpm test:projeto`, typecheck e build. QA independente e os dois checks no SHA final precedem a integração pela fila. Se a leitura ampliar o acesso ou alterar a escrita, suspender a entrega e restaurar a política anterior pelo fluxo do projeto. Sem migração ou alteração de grupos.
