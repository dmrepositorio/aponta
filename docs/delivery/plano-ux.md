# Plano de evolução do Design System do Aponta

Revisão de 22/12/2026, com base na versão de produção `6191556b`. A meta é que uma melhoria compartilhada chegue às telas consumidoras e que cada fluxo preserve suas regras de negócio. Consulte os [23 princípios de UX e exemplos de aceite](../architecture/leis-de-ui.md) e o [Storybook publicado](https://storybook.aponta.cloud/?path=/story/ds-leis-de-ui-listagens--organizacoes).

## Roteiro

| Etapa                   | Situação        | Resultado e evidência                                                                                                                             |
| ----------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Leis de UX           | Publicada       | Princípios UX-001 a UX-023 e critérios de uso no [guia](../architecture/leis-de-ui.md).                                                           |
| 2. Campos e seletores   | Publicada       | Alturas, busca, rótulos e mensagens no Novo Chamado. [PR 936](https://github.com/dmrepositorio/aponta/pull/936).                                  |
| 3. Botões e ações       | Publicada       | Ações secundárias, teclado e confirmação de remoção no checklist. [PR 942](https://github.com/dmrepositorio/aponta/pull/942).                     |
| 4. Formulários          | Publicada       | Campos agrupados e ações acessíveis no celular e no teclado. [PR 944](https://github.com/dmrepositorio/aponta/pull/944).                          |
| 5. Grades               | Publicada       | Filtros, paginação, arraste, largura e seleção por ID em Organizações. [PR 950](https://github.com/dmrepositorio/aponta/pull/950).                |
| 6. Adoção nas listagens |  Publicada   | Começar por Chamados. Avaliar as demais tabelas pela tarefa de quem as usa.                                                                       |
| 7. Modais e mensagens   | Em andamento    | Preservar preenchimento, explicar falhas, impedir envio duplicado e validar Escape, foco e cancelamento.                                          |
| 8. Navegação            | Planejada       | Conferir menus por perfil, abas, caminho da página, atalhos, preferências e uso no celular.                                                       |
| 9. Kanban               | Planejada       | Indicar destinos permitidos, confirmar o resultado do movimento e explicar recusas sem perder a posição do cartão.                                |
| 10. Auditoria           | Planejada       | Conferir os 23 princípios aplicáveis por fluxo, contraste, foco, teclado, leitores de tela, responsividade, duplicações e cobertura no Storybook. |

“Publicada” identifica o escopo do PR. A cobertura de todas as telas é verificada nas etapas 6 e 10.

## Etapa 6 — inventário e sequência

Publicadas no [PR #953](https://github.com/dmrepositorio/aponta/pull/953), as etapas [6.1 — ordem](https://github.com/dmrepositorio/aponta/issues/952) e [6.2 — largura e ordenação](https://github.com/dmrepositorio/aponta/issues/954) seguem os [critérios da #951](specs/GH-951.md).

Na versão de referência, Organizações, Usuários, Contratos, Mesas de serviço e Liberações usam `EzEntityGrid`. Todas recebem o arraste e o ajuste de largura. A seleção por ID estável depende da adoção de `getRowId` por cada tela. Rever essa configuração antes de liberar ações em lote.

Há 11 usos diretos de `EzGridWrapper` fora do DS, em dez arquivos. O painel de conversas tem duas tabelas. A lista de Chamados já usa esse contêiner, com cabeçalhos e linhas próprios.

| Ordem proposta | Entrega                                                   | Como conferir                                                                                                                                                                                                                                              |
| -------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 6.1            | Chamados — mover colunas e guardar a ordem por usuário    | Arrastar nos dois sentidos, recarregar, ocultar e reexibir. Cabeçalhos e dados continuam alinhados, sem expor colunas restritas.                                                                                                                           |
| 6.2 | Chamados — largura, restauração e ordenação remota | Ajustar a divisória sem alterar as vizinhas. Reabrir em duas contas. Clicar no título alterna a direção e atualiza a URL. Restaurar colunas mantém filtros, agrupamento e ordenação. |
| 6.3            | Chamados — harmonizar filtros e paginação                 | Testar busca, URL compartilhada, troca de página, retorno, contagem, ordenação no servidor, agrupamento da página atual e cartões no celular.                                                                                                              |
| 6.4            | Avaliar as demais tabelas, uma entrega por vez            | Revisar apontamentos e pré-apontamentos, relatórios comercial, de faturamento e carga de trabalho, conversas do dashboard, credenciais, auditoria do cofre e rotinas agendadas. Registrar por tela quais recursos ajudam e quais devem permanecer simples. |

No Chromium, a grade de Chamados em 1440 e 768 px acompanhou o ajuste de +48 e −60 px com mouse e toque simulado. As demais larguras permaneceram estáveis. Cartões conferidos em 320 e 390 px. Sem validação em aparelho físico. A API aceita preferências anteriores. A gravação da largura ocorre ao fim do gesto.

A etapa [6.3 — filtros e paginação](specs/GH-955.md) foi publicada pelo [PR #957](https://github.com/dmrepositorio/aponta/pull/957). Na validação com 13 colunas, os filtros quebravam para outra linha. O [PR #960](https://github.com/dmrepositorio/aponta/pull/960) publicou a [revisão de legibilidade](specs/GH-958.md). Antes do inventário 6.4, o [controle de colunas](specs/GH-961.md) protege a última coluna, sinaliza a ordenação e permite reorganizar a grade pelo teclado.

Na etapa 6.4, o [PR #965](https://github.com/dmrepositorio/aponta/pull/965) adaptou filtros e ações de apontamentos a painéis estreitos. O [histórico de apontamentos](specs/GH-966.md) recebe ordenação e ajuste de largura por usuário. Pré-apontamentos mantém cinco itens por página e ações de cronômetro, sem personalização de colunas. No [relatório comercial](specs/GH-969.md), as cinco colunas mantêm largura automática, com ordenação local para comparar contratos e cartões quando o painel fica estreito. Essa adaptação foi publicada pelo [PR #971](https://github.com/dmrepositorio/aponta/pull/971). O [PR #974](https://github.com/dmrepositorio/aponta/pull/974) publicou a exportação em PDF e Excel no Resultado gerencial e no Faturamento Base.

Em [Faturamento Base](specs/GH-975.md), manter sete colunas com largura definida pelo painel, indicadores rotulados por cliente em telas estreitas e totais na última linha. A ordenação local vale também para a exportação. Antes de Carga de Trabalho, a [consolidação por cliente](specs/GH-978.md) reúne mensalidades e lançamentos por competência. A memória de cálculo acompanha a tela, o PDF e o Excel. Meses parciais e empreitadas sem competência definida ficam pendentes de conferência.

Faturamento Base foi publicado pelos PRs #977 e #980. Em [Carga de Trabalho](specs/GH-981.md), manter as duas colunas lado a lado com largura automática, inclusive no celular. A busca por atendente e a ordenação valem para a tabela e os arquivos PDF e Excel. O total considera o histórico autorizado e a busca atual. Essa etapa foi publicada pelo PR #983.

Em [Chats do painel](specs/GH-984.md), usar buscas independentes e exibir rótulos por registro em painéis estreitos. A API ainda fornece indicadores provisórios. Adiar ordenação e exportação de métricas até haver medições reais. Publicado pelo PR #986.

Em [Credenciais do cofre](specs/GH-987.md), manter a busca por nome, a ordenação do servidor e dez itens por página. Agrupar campos por credencial quando faltar espaço. Preservar o mascaramento e descartar respostas de cópia após mudança de contexto. Sem exportação, filtros de segredos ou personalização das colunas. Publicado pelo PR #989.

Em [Auditoria](specs/GH-990.md), promover o acesso ao menu principal. Manter a rota do cofre e o atalho para quem pode consultar o histórico. Publicado pelo PR #992.

Na [consulta de auditoria](specs/GH-994.md), usar a mesma regra de acesso por link direto e pelo menu. Manter a busca explícita, a ordem cronológica decrescente e 20 registros por página. Em painéis estreitos, rotular os cinco valores por registro. Sem exportação de dados de acesso ou ordenação parcial. Essa revisão foi publicada pelo [PR #996](https://github.com/dmrepositorio/aponta/pull/996).

Em [Tarefas agendadas](specs/GH-997.md), manter até dez execuções por tarefa na ordem da API, sem paginação, exportação ou ajuste de colunas. Exibir os quatro campos com rótulos em painéis estreitos e permitir abrir erros longos por toque ou teclado. Publicado pelo [PR #999](https://github.com/dmrepositorio/aponta/pull/999).

## Etapa 7 — modais e mensagens

Começar pela [#898](https://github.com/dmrepositorio/aponta/issues/898) no Novo Chamado. Com o título em foco, Escape deve usar a mesma confirmação de Voltar, inclusive logo após digitar. Continuar editando e Escape no diálogo preservam o texto e devolvem o foco ao campo. Descartar volta ao catálogo. Conferir também o formulário intacto e a prioridade de modais. Manter o cancelamento local de campos que salvam ao perder o foco.

A correção do Escape foi publicada pelo [PR #1001](https://github.com/dmrepositorio/aponta/pull/1001). No [vínculo com o Ticket Pai](https://github.com/dmrepositorio/aponta/issues/918), enviar o protocolo selecionado após a criação. Conferir que o vínculo persiste após recarregar e que os links levam do filho ao pai e de volta. Se a API recusar o vínculo, preservar o chamado criado e o aviso da falha sem repetir o envio.

## Pendências dos testes de usuário

Reproduzir na versão vigente antes de alterar código. Reutilizar as issues de origem. Se houver risco de perda de dados ou acesso indevido, reavaliar a prioridade antes da próxima entrega.

| Prioridade sugerida | Itens a verificar                                                                                                                                                                                                                                                                                                          |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alta                | [#918 vínculo com pai](https://github.com/dmrepositorio/aponta/issues/918), [#926 edição simultânea](https://github.com/dmrepositorio/aponta/issues/926), [#899 recusa de anexo](https://github.com/dmrepositorio/aponta/issues/899) |
| Média               | [#928 recusa no Kanban](https://github.com/dmrepositorio/aponta/issues/928), [#730 busca de empresa](https://github.com/dmrepositorio/aponta/issues/730), [#729 digitação de horas](https://github.com/dmrepositorio/aponta/issues/729), [#727 fechar abas](https://github.com/dmrepositorio/aponta/issues/727)            |
| Posterior           | [#721 modo escuro](https://github.com/dmrepositorio/aponta/issues/721) após revisar contraste e tokens.                                                                                                                                                                                                                    |

## Acompanhamento

Seguir o [fluxo de entrega](WORKFLOW.md) com uma entrega ativa. Triagem registra o problema e a prova de aceite. Arquitetura identifica o que pode ser compartilhado. Desenvolvimento registra o teste que falhou e a correção. Qualidade revisa o commit final de forma independente. Entrega acompanha CI, fila e produção. A liderança resolve bloqueios.

Antes de concluir cada etapa, atualizar esta página com PR, evidências, telas cobertas e exceções. Para mudanças visuais, conferir no Storybook e no fluxo real com dados de teste, incluindo teclado, toque e larguras de 320, 390, 768 e 1440 px. Registrar o que ficou sem teste. Marcar como publicada somente após a confirmação do deploy.
