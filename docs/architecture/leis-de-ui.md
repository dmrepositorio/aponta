# Leis de UI no Design System do Aponta

Veja o [plano de evolução e a cobertura por tela](../delivery/plano-ux.md).

A tarefa de referência é abrir um chamado com uma mão no celular ou pelo teclado no computador. No Storybook, abra **DS → Leis de UI → Novo chamado**. A história **Envio** simula a conclusão. **Recuperação** falha na primeira tentativa para demonstrar como preservar o preenchimento. Os exemplos usam apenas estado local e não criam chamados.

Antes de mudar uma tela, identifique a tarefa e o perfil. Selecione as linhas aplicáveis e confira sempre UX-021 a UX-023. No parecer, registre o que observou, o que falta testar e os motivos de qualquer exceção. A tabela adapta os [23 princípios do Guia de Desenvolvimento](https://github.com/alfredo-maia/ia-skills/blob/76aff9fe38df94c2b5006c4ac7fe7b12970c9f66/skills/guia-frontend/references/pilares.md).

## O que os componentes já fazem

- `EzActionsButton` agrupa escolhas secundárias. As setas abrem o menu e percorrem itens disponíveis. Home e End vão aos extremos. Escape devolve o foco. Tab segue o fluxo. A seleção devolve o foco antes de chamar a ação para permitir que ela o leve a um diálogo ou campo.
- Em dispositivos com ponteiro principal impreciso, `ez-touch-target` estabelece mínimo de 44 px em cada dimensão com `--control-touch-target`. Aplicado a `EzButton`, gatilho e opções de `EzActionsButton`, rótulo de `EzCheck`, caixas de texto, data e seleção múltipla e controle de visibilidade da senha. Em layouts densos, permita quebra de linha em vez de cortar o controle.
- `EzCheck`, `EzClassicInput`, `EzClassicTextArea`, `EzTextInput`, `EzTextArea`, `EzDateInput` e `EzMultiSelect` associam ajuda e erro ao campo. Passe `message` e use `hasError` só quando houver erro. Descrições externas são preservadas sem repetir IDs. Os campos clássicos também geram ID quando o consumidor não o informa.

## Decisões de composição e aceite

As regras abaixo orientam o uso dos componentes. O fluxo de negócio, a persistência e a autorização continuam sob responsabilidade da tela e da API.

| ID | Princípio | Como aplicar e conferir |
|---|---|---|
| UX-001 | Hick | Deixe Enviar chamado visível. Agrupe modelos em um menu secundário. |
| UX-002 | Fitts, tamanho | Toque no rótulo e nas bordas. Confira o alvo real e a distância entre ações. |
| UX-003 | Jakob | Mantenha busca, Voltar e navegação por teclado previsíveis. Preserve o filtro ao retornar. |
| UX-004 | Proximidade | Posicione ajuda e erro junto ao campo. Confira a descrição acessível ao focar. |
| UX-005 | Miller | Divida formulários longos em grupos nomeados e mostre o contexto necessário em cada um. |
| UX-006 | Doherty | Use `loading` no `EzButton` e um verbo de progresso enquanto aguarda. Impeça reenvio. |
| UX-007 | Von Restorff | Use uma ação primária por decisão, com texto claro mesmo sem cor. |
| UX-008 | Fitts, distância | Posicione a conclusão após o último campo e teste com o teclado virtual aberto. |
| UX-009 | Posição serial | Priorize ações frequentes e apresente consequências antes de confirmar. |
| UX-010 | Pico-fim | Confirme qual chamado foi enviado e indique onde acompanhar a resposta. |
| UX-011 | Zeigarnik | Ao interromper, mostre o que falta e permita retomar somente no contexto autorizado. |
| UX-012 | Occam | Peça só o necessário. Identifique o que é opcional. |
| UX-013 | Tesler | Reaproveite o contexto e ofereça modelos sem sobrescrever conteúdo digitado. |
| UX-014 | Postel | Aceite variações legítimas e valide regras na API. Preserve o valor digitado em caso de erro. |
| UX-015 | Murphy | Simule falha e repetição. Preserve o formulário e proteja a operação contra duplicação também no servidor. |
| UX-016 | Semelhança | Use as mesmas variantes e verbos para ações equivalentes. Reserve perigo para consequências destrutivas. |
| UX-017 | Conectividade | Agrupe passos relacionados e identifique a etapa atual em texto. |
| UX-018 | Parkinson | Remova confirmações repetidas em ações reversíveis e rotineiras. |
| UX-019 | Carga cognitiva | Mostre a síntese primeiro e ofereça detalhes com `EzCollapsibleBox`. Mantenha avisos essenciais visíveis. |
| UX-020 | Gradiente de meta | Alimente `EzProgressBar` com etapas concluídas. Se o total for desconhecido, mostre a operação em curso. |
| UX-021 | Design ético | Deixe opções facultativas desmarcadas. Torne aceitar e recusar igualmente acessíveis. |
| UX-022 | Privacidade | Explique quem usa o dado e para qual fim no ponto da coleta. Não exiba segredos em exemplos ou erros. |
| UX-023 | Segurança | Antes de excluir, identifique o recurso e o efeito em `EzModal`, ofereça cancelar e confira a autorização no servidor. |

## Dimensões e busca nos formulários

Use `fieldHeight` de `components/ds/utils.ts` nos controles de formulário. A altura padrão é 42 px. A variante clássica usa 32 px e a compacta usa 32 px a partir de `sm`. Em dispositivos com ponteiro impreciso, mantenha o alvo de toque de pelo menos 44 px. A largura acompanha a coluna do formulário. Campos de várias linhas podem crescer.

A história Novo Chamado usa o mesmo `TicketFormClassificationFields` da aplicação com dados fictícios. Cliente e Solicitante usam `EzSearch`. Mesa usa `EzComboBox` com `searchPlaceholder` para permitir busca por nome. Reserve o seletor simples para listas curtas, como Prioridade.

Nos seletores, aplique Fitts também às opções e aos botões de limpar e remover. Em telas de toque, reserve pelo menos 44 px para cada alvo. Para manter a semelhança visual, alinhe os rótulos e permita que nomes longos quebrem linha na lista. O hook `useSelectorList` reposiciona a lista quando o teclado reduz a área visível.

Pela lei de Jakob, reabrir Cliente mostra as alternativas e Escape mantém a escolha anterior. Pelo princípio de Postel, a busca aceita texto sem acentos e preserva a grafia dos resultados.

## Texto, data e hora

Os cinco campos de texto, texto longo, data, hora e data com hora compartilham rótulos e mensagens. Identificadores longos podem quebrar linha. O erro permanece junto ao campo, com ícone e texto associado à entrada. Ao passar uma orientação externa por `aria-describedby`, preserve também a mensagem local.

Em Data e Hora, os botões de calendário e relógio seguem o alvo de toque de Fitts. A tecla Enter aciona o seletor nativo. Quando o navegador recusa essa ação, o foco volta à entrada. Data com hora mantém a variante clássica no desktop. O navegador controla o formato exibido.

## Botões e ações

Use `EzButton` para a ação principal e `EzActionsButton` para opções secundárias. Se houver uma ação frequente com variações, `EzSplitButton` mantém a decisão principal à vista e reúne as alternativas na seta. O foco na ação principal permite enviar um formulário com `type="submit"`. A seta e as alternativas não enviam o formulário.

- **Hick e Von Restorff** — escolha um único botão primário por decisão. Dê nome acessível a botões que mostram apenas ícones.
- **Fitts e Jakob** — no toque, reserve 44 px para cada parte do botão e para as opções. No teclado, abra pela seta, navegue com as setas ou Home e End e volte com Escape.
- **Doherty** — ligue `loading` ao estado real da operação. No botão dividido, a espera bloqueia as duas partes. A aplicação continua responsável por impedir reenvio em outras rotas de entrada.
- **Prevenção de erros** — identifique o alvo antes de excluir. No checklist, o diálogo abre com foco em Cancelar. Use `lockWhileLoading` junto de `confirmLoading` quando o pedido já enviado não admitir cancelamento. Em caso de falha, ofereça nova tentativa.

## Roteiro de verificação

1. Em 320 e 390 px, abra Modelos com toque. Confira as duas bordas, os alvos e a ausência de rolagem horizontal. Repita no desktop com teclado.
2. Envie sem assunto. O foco deve voltar ao campo e a orientação dar lugar ao erro. Selecione um modelo e altere o texto. Busque uma mesa pelo nome e confirme com Enter antes de enviar.
3. Em Recuperação, observe o estado de envio, o texto preservado na falha, a segunda tentativa e o foco na confirmação. Nenhum dado deve sair da demonstração.
4. Em **DS → Leis de UI → Seletores → Nomes parecidos**, use 320 px de largura e busque `sao jose`. Confira se dá para distinguir as unidades Norte e Sul, selecione Norte e limpe Cliente. O foco deve voltar à busca. Abra Situação perto da borda inferior e confira se todas as opções ficam acessíveis. Em 1440 px, compare o alinhamento dos quatro campos.
5. Em **DS → Leis de UI → Campos → Agendamento**, avance o término de 09h30 para 11h30 no mesmo dia. O erro deve dar lugar à orientação, mantendo o assunto e as observações. Em Novo Agendamento, confira se as datas e horas de início e término têm nomes distintos.
6. Em **DS → Leis de UI → Botões → Nota interna**, abra Mais ações ao lado de Salvar nota. Confira se a navegação ignora Salvar e encerrar. Escolha Salvar como modelo e observe o bloqueio durante a espera. Abra a lixeira e cancele com Escape. Confirme que o texto continua no campo. Repita em 320 px e em tablet com toque.
7. Em `apps/web`, execute `pnpm exec vitest run src/components/ds/{LeisUI,SelectorUx,FieldUx,ButtonUx,EzDialog}.test.tsx src/components/tickets/TicketChecklist.test.tsx`. Para verificar os consumidores, rode também a suíte web. Automação não substitui o teste com leitor de tela, o uso em aparelho físico ou o aceite visual do usuário.

## Formulários e agrupamentos

Use `EzFieldset` com uma legenda curta para campos da mesma decisão. Mantenha os pares próximos, na ordem de leitura do DOM. O grupo ocupa a largura disponível e a grade interna controla as colunas. No Novo Chamado, Cliente e Solicitante vêm antes de Mesa e Prioridade. Os vínculos opcionais ficam depois do conteúdo. Em telas estreitas, empilhe as ações com o texto completo.

Em **DS → Leis de UI → Formulários → Novo Chamado**, teste 320, 390, 768 e 1440 px. Confira as quatro legendas e avance com Tab. Selecione e limpe Cliente e Solicitante. Preencha Mesa, Título e Descrição. Abra o seletor de arquivos pelo teclado. Cancele um agendamento e verifique se a data foi descartada. Salvar e criar novo deve reiniciar a demonstração sem chamar a API.

## Listagens e ações de linha

Em grades com ações em lote e dados locais, passe um identificador estável em `getRowId`. Ao filtrar, descarte as marcas fora do resultado. Preserve as marcas das outras páginas do mesmo resultado. Ao voltar de um detalhe que desmontou a grade, limpe também a seleção da barra de ações. Organizações é o primeiro consumidor desse contrato.

Use um botão com o nome da entidade para abrir o cadastro. Mantenha alvos de 44 px em telas de toque e devolva o foco ao controle da coluna ao aplicar ou cancelar um filtro. A paginação deve anunciar a faixa e identificar a grade.

Em **DS → Leis de UI → Listagens → Organizações**, marque uma empresa e busque outra em 768 e 1440 px. Confira se a seleção ficou vazia. Teste também em 320 e 390 px, onde o modo compacto oculta a seleção. Abra o cadastro pelo nome, navegue no menu com as setas, feche com Escape, filtre e avance uma página. A rolagem horizontal deve ficar na tabela.

Para reordenar, arraste o título de uma coluna livre. A metade esquerda do destino indica inserção antes, e a direita indica inserção depois. Na demonstração, leve Nome para depois de Usuários e confirme que Aurora continua em Nome. Repita no sentido inverso e cancele um arraste com Escape. Colunas fixas precisam ser liberadas pelo menu antes da movimentação.

A divisória à direita do título ajusta a largura. Confira se mover 80 px aumenta a coluna em 80 px, respeitando os limites, sem mudar a largura das vizinhas. Solte e mova o mouse novamente. A grade deve manter o ajuste e a ordem dos registros. Faça o mesmo depois de mover a coluna e teste com toque. A tabela preenche o espaço disponível até o primeiro ajuste manual.

Em **DS → Leis de UI → Listagens → Chamados**, arraste Número para depois de Cliente, agrupe por Status e recolha um grupo. Retorne Número à primeira posição. Confirme que o grupo permanece recolhido e que clicar em Título ordena os registros. A demonstração mantém os ajustes somente em memória. No sistema, recarregue a lista e confirme a ordem salva para o usuário em `tickets-list`. Faça login em outra conta de teste para conferir o isolamento. Em telas abaixo de 640 px, confira os cartões.

Em Chamados, arraste a borda direita do cabeçalho para alterar a largura. A divisória compartilhada com Organizações deve acompanhar o ponteiro sem deslocar o conteúdo para outra coluna. Clique no nome de uma coluna com seta para alternar a direção. No celular, use **Ordenar por**. A API ordena antes de paginar. A origem segue a sequência do enum e a mesa usa o nome cadastrado, que pode diferir do nome de exibição. SLA, telefone e ramal ficam fora da ordenação.

Use **Restaurar colunas** para repor posição, visibilidade e largura. Confirme que agrupamento, filtros e direção da ordenação permanecem. A preferência aceita até 200 larguras entre 48 e 2048 px.

### Filtros e paginação de Chamados

Em **DS → Leis de UI → Listagens → Chamados**, avance até a página 3 para conferir os registros 41 a 45. Troque para 10 linhas e pesquise “Impressora”. A demonstração usa 45 chamados fictícios e filtra localmente. Confira o foco ao atingir a última página e os cartões em celular.

Na aplicação, a API filtra, ordena e pagina a lista. A faixa considera o total informado pelo servidor. Agrupar afeta a página atual. Com até 10 registros e o tamanho padrão de 20, basta a contagem. Uma escolha de 10, 50 ou 100 permanece na URL. Ao aplicar a Busca avançada, a consulta recomeça na primeira página e preserva a visualização, a ordenação e o limite. Voltar sem aplicar recupera a consulta anterior.

### Filtrar valores em Chamados

Na mesma demonstração, abra o funil de **Cliente**, marque Aurora e Boreal e clique em **Aplicar**. A lista mostra oito chamados. Em **Status**, marque Aberto para ver quatro. A aba **Selecionados** permite revisar as marcações. **Cancelar** descarta a edição. **Limpar** remove só a restrição da coluna. O botão acima da lista também permite remover o filtro após ocultar a coluna. No celular, use **Filtrar por coluna**. O menu de **Agrupar por** deve exibir as opções sem dividir palavras mesmo quando o campo fechado exibe “Nenhum”.

A API calcula valores e contagens de todas as páginas acessíveis, mantendo a busca e os filtros das outras colunas. Os campos disponíveis são número, título, cliente, origem, prioridade, status, estágio, mesa de serviço, grupo de recursos, responsável, solicitante e e-mail do solicitante. O parâmetro `columnFilters` admite até 100 valores por coluna e 4.000 caracteres no JSON. Antes de compartilhar um link, confira os valores visíveis na URL. Datas usam o período da busca avançada. SLA, telefone e ramal ficam fora do seletor.
