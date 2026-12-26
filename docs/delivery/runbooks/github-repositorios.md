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
