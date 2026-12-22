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
| 6. Adoção nas listagens | Em andamento | Começar por Chamados. Avaliar as demais tabelas pela tarefa de quem as usa.                                                                       |
| 7. Modais e mensagens   | Planejada       | Preservar preenchimento, explicar falhas, impedir envio duplicado e validar Escape, foco e cancelamento.                                          |
| 8. Navegação            | Planejada       | Conferir menus por perfil, abas, caminho da página, atalhos, preferências e uso no celular.                                                       |
| 9. Kanban               | Planejada       | Indicar destinos permitidos, confirmar o resultado do movimento e explicar recusas sem perder a posição do cartão.                                |
| 10. Auditoria           | Planejada       | Conferir os 23 princípios aplicáveis por fluxo, contraste, foco, teclado, leitores de tela, responsividade, duplicações e cobertura no Storybook. |

“Publicada” identifica o escopo do PR. A cobertura de todas as telas é verificada nas etapas 6 e 10.

## Etapa 6 — inventário e sequência

Acompanhe a [implementação #952](https://github.com/dmrepositorio/aponta/issues/952), a [issue #951](https://github.com/dmrepositorio/aponta/issues/951) e os [critérios da etapa 6.1](specs/GH-951.md).

Na versão de referência, Organizações, Usuários, Contratos, Mesas de serviço e Liberações usam `EzEntityGrid`. Todas recebem o arraste e o ajuste de largura. A seleção por ID estável depende da adoção de `getRowId` por cada tela. Rever essa configuração antes de liberar ações em lote.

Há 11 usos diretos de `EzGridWrapper` fora do DS, em dez arquivos. O painel de conversas tem duas tabelas. A lista de Chamados já usa esse contêiner, com cabeçalhos e linhas próprios.

| Ordem proposta | Entrega                                                   | Como conferir                                                                                                                                                                                                                                              |
| -------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 6.1            | Chamados — mover colunas e guardar a ordem por usuário    | Arrastar nos dois sentidos, recarregar, ocultar e reexibir. Cabeçalhos e dados continuam alinhados, sem expor colunas restritas.                                                                                                                           |
| 6.2            | Chamados — ajustar e guardar larguras, restaurar o padrão | A divisória acompanha o ponteiro. Soltar encerra o gesto. Reabrir restaura o ajuste. Restaurar afeta apenas as preferências da grade acordadas.                                                                                                            |
| 6.3            | Chamados — harmonizar filtros e paginação                 | Testar busca, URL compartilhada, troca de página, retorno, contagem, ordenação no servidor, agrupamento da página atual e cartões no celular.                                                                                                              |
| 6.4            | Avaliar as demais tabelas, uma entrega por vez            | Revisar apontamentos e pré-apontamentos, relatórios comercial, de faturamento e carga de trabalho, conversas do dashboard, credenciais, auditoria do cofre e rotinas agendadas. Registrar por tela quais recursos ajudam e quais devem permanecer simples. |

A preferência de tela existente aceita ordem e visibilidade. Para persistir larguras, prever validação na API e compatibilidade com preferências antigas. Evitar gravar a cada pixel. Manter filtros, ordenação e paginação remotos sob um único controle para evitar filtrar ou paginar duas vezes.

## Pendências dos testes de usuário

Reproduzir na versão vigente antes de alterar código. Reutilizar as issues de origem. Se houver risco de perda de dados ou acesso indevido, reavaliar a prioridade antes da próxima entrega.

| Prioridade sugerida | Itens a verificar                                                                                                                                                                                                                                                                                                          |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alta                | [#898 título perdido com Escape](https://github.com/dmrepositorio/aponta/issues/898), [#918 vínculo com pai](https://github.com/dmrepositorio/aponta/issues/918), [#926 edição simultânea](https://github.com/dmrepositorio/aponta/issues/926), [#899 recusa de anexo](https://github.com/dmrepositorio/aponta/issues/899) |
| Média               | [#928 recusa no Kanban](https://github.com/dmrepositorio/aponta/issues/928), [#730 busca de empresa](https://github.com/dmrepositorio/aponta/issues/730), [#729 digitação de horas](https://github.com/dmrepositorio/aponta/issues/729), [#727 fechar abas](https://github.com/dmrepositorio/aponta/issues/727)            |
| Posterior           | [#721 modo escuro](https://github.com/dmrepositorio/aponta/issues/721) após revisar contraste e tokens.                                                                                                                                                                                                                    |

## Acompanhamento

Seguir o [fluxo de entrega](WORKFLOW.md) com uma entrega ativa. Triagem registra o problema e a prova de aceite. Arquitetura identifica o que pode ser compartilhado. Desenvolvimento registra o teste que falhou e a correção. Qualidade revisa o commit final de forma independente. Entrega acompanha CI, fila e produção. A liderança resolve bloqueios.

Antes de concluir cada etapa, atualizar esta página com PR, evidências, telas cobertas e exceções. Para mudanças visuais, conferir no Storybook e no fluxo real com dados de teste, incluindo teclado, toque e larguras de 320, 390, 768 e 1440 px. Registrar o que ficou sem teste. Marcar como publicada somente após a confirmação do deploy.
