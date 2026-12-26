# Repositórios privados de entregas técnicas

A [etapa 2.2 da SPEC #1022](../specs/GH-1022.md) começa desligada. Publicar o Aponta não concede acesso nem cria repositórios. A opção permite que um consultor confirme a geração privada na organização configurada. Não executa ações em GitHub Projects nem configura pipelines.

## Antes de ativar

1. Validar a organização e a instalação do GitHub App configuradas para destinos. Uma instalação limitada a alguns repositórios ainda pode consultar, mas não comprova ausência. Para oferecer criação, a API exige a seleção completa da organização. Rever o alcance com o responsável pela instalação antes de conceder permissões.
2. Verificar se a instalação oferece [criação por modelo](https://docs.github.com/en/rest/repos/repos#create-a-repository-using-a-template). A consulta pede somente leitura de metadados. A confirmação pede um token separado com leitura de conteúdo e [criação de repositórios](https://github.blog/changelog/2026-10-13-github-app-improvements-for-least-privilege-and-management/) (`contents: read` e `repository_creation: write`). Não conceder administração geral para contornar falhas. Manter a chave privada no mecanismo de segredos da implantação.
3. O ADMIN autorizado configura o nome simples em **GitHub → Tipos**. Conferir se o repositório da organização está ativo e marcado como modelo. Revisar seu conteúdo e garantir que não inclua segredos, dados de clientes ou workflows indesejados.
4. Conceder ao grupo interno escolhido `CREATE_GITHUB_REPOSITORIES` e `MANAGE_JIRA_GITHUB_ISSUES`. Conferir o acesso do consultor ao cliente, ao chamado e à seção GitHub da mesa. Nem o perfil ADMIN isolado autoriza a criação.
5. Executar `scripts/e2e_destinations_offline.sh`. O ensaio usa banco descartável e GitHub simulado. Ele não valida a instalação da DM. Após validar a configuração e obter autorização de ativação, usar o fluxo normal de configuração da API com `FEATURE_GITHUB_CHAMADO`, `FEATURE_GITHUB_DESTINOS` e `FEATURE_GITHUB_CRIAR_REPOSITORIOS` habilitadas.

## Operação e recuperação

- Havendo candidato elegível, consultar ou vincular. Sem candidato, conferir organização, nome, modelo e visibilidade privada na prévia. Cancelar não reserva o nome. Uma prévia sem envio expira em dez minutos.
- Se a resposta se perder, o autor usa **Retomar vínculo** na entrega de origem. O Aponta consulta o destino e verifica a identidade. Uma reserva em andamento bloqueia nova geração para o mesmo nome, inclusive em outro chamado.
- Se o vínculo continuar pendente, conferir o acesso da instalação e a existência do destino privado. Quando não houver referência remota salva, a recuperação exige evidência do modelo e da data de criação. Sem evidência suficiente, encaminhar para revisão com os identificadores internos da entrega e da tentativa. Não apagar reservas, não repetir a criação manualmente e não enviar tokens ou dados do cliente.
- Para interromper novas criações, desligar apenas `FEATURE_GITHUB_CRIAR_REPOSITORIOS`. As reservas e os vínculos persistem. A consulta anterior segue disponível se habilitada. A retomada pela confirmação requer reativação.

## Liberar issues após vincular um repositório

A criação do repositório e a publicação de issues são operações independentes. Um repositório gerado de um modelo não entra automaticamente em `GITHUB_LINK_REPOSITORIES`. A lista é compartilhada por todas as mesas, inclusive nos chamados sem entrega. Antes de incluir um destino, confirme se a equipe que gerencia esses chamados pode conhecer o nome do repositório e enviar conteúdo para ele.

1. Confira no GitHub a visibilidade do destino, se Issues está habilitado e se o App tem leitura e escrita de issues. Confirme a organização e o acesso da instalação. Não amplie as permissões de grupos para contornar uma recusa.
2. Confira os nomes completos autorizados em `GITHUB_LINK_REPOSITORIES` no ambiente protegido da API. Separe os destinos por vírgulas e preserve os vínculos anteriores. Remover um nome revoga a autorização global. Uma entrega privada elegível ainda pode autorizar suas próprias issues. Não use curingas nem inclua todos os repositórios visíveis ao App.
3. Execute `bash scripts/e2e_github_offline.sh` no checkout de desenvolvimento com dados fictícios. Repita acrescentando o argumento `vazio` e depois `reversao` para testar sem lista global e com a autorização adicional desligada. Confira o destino na revisão, a recusa de uma issue de outro repositório e a retomada após perda de resposta. Execute também `bash scripts/e2e_destinations_offline.sh` para conferir a primeira issue no privado criado por modelo. Os ensaios não publicam no GitHub.
4. Para ativar, configure `FEATURE_GITHUB_CRIAR_ISSUE=true` com `FEATURE_GITHUB_CHAMADO=true`. Para entregas técnicas, mantenha também `FEATURE_GITHUB_DESTINOS=true`. A API carrega o ambiente na publicação normal. Confira em `GET /api/feature-flags` se as chaves correspondentes estão ativas.
5. Com um usuário interno autorizado, na aba **GitHub → Issues e PRs**, confira se **Criar issue** mostra a entrega correta. Verifique a seção GitHub da mesa e a permissão `MANAGE_JIRA_GITHUB_ISSUES`. Se o chamado tiver entregas, o destino precisa estar vinculado e elegível. Para uma conferência sem publicação, saia antes de confirmar.

Se o repositório for público, qualquer pessoa poderá ler o texto publicado. Revise o conteúdo sem incluir dados do cliente. Se o envio ficar incerto, siga a [recuperação por tentativa](../specs/GH-1018.md#se-o-github-não-devolver-o-número). Para suspender novos envios, ajuste apenas `FEATURE_GITHUB_CRIAR_ISSUE=false`, publique pelo fluxo normal e confirme a flag. A mudança mantém os vínculos locais e não apaga issues no GitHub.

## Autorizar issues privadas por entrega

Por padrão, `FEATURE_GITHUB_ISSUES_POR_ENTREGA` fica desligada. Para ativar a autorização adicional, use o fluxo normal de configuração da API com `FEATURE_GITHUB_ISSUES_POR_ENTREGA=true`, GitHub do chamado e destinos habilitados. Confira `github-issues-por-entrega` em `GET /api/feature-flags`. Para publicar novas issues, mantenha também a criação de issues habilitada.

- Em **Entregas**, confira o cliente, o tipo e o repositório salvo. Vale tanto para um privado existente quanto para um criado pelo Aponta. O destino precisa estar ativo, privado, acessível à instalação e com Issues habilitado. Modelos e destinos de visibilidade interna ficam fora dessa autorização.
- Em **Issues e PRs**, confira que o consultor autorizado consegue revisar uma issue ou colar a URL de uma issue do mesmo destino. A autorização se restringe à entrega do chamado. Para PRs, chamados avulsos e destinos públicos, continua valendo a lista global. Deixar a variável da lista vazia desabilita os avulsos. Omiti-la usa o padrão `dmrepositorio/aponta`.
- Se o destino sumir, confira primeiro o acesso à mesa, o cliente atual, a permissão do usuário e a instalação. Uma consulta inconclusiva bloqueia o destino privado. Evite incluir o repositório na lista global como correção. Se a publicação já ocorreu, recupere a tentativa sem reenviar o texto.
- Para reverter, configure `FEATURE_GITHUB_ISSUES_POR_ENTREGA=false` e confira o valor após publicação. Os vínculos privados fora da lista deixam de aparecer. Os registros locais e as issues no GitHub permanecem. Verifique se há tentativas pendentes antes de reativar.
