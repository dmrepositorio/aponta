# Validação de aceite do Aponta

**142 casos avaliados** em 19/12/2026 na versão [80c5bc2](https://github.com/dmrepositorio/aponta/commit/80c5bc2255f4b20e83a9cc1cf3e6a74cfcca43aa). A execução usou o Chrome em ambiente local com dados de teste.

| Aprovados | Reprovados | Inconclusivos | Pendentes |
| ---: | ---: | ---: | ---: |
| 104 | 24 | 14 | 0 |

Os 38 casos sem aprovação voltaram para correção e reteste. A tabela abaixo registra a situação na data da execução. Consulte as issues para acompanhar as mudanças posteriores.

- [Painel interativo](./Aponta-142.html) · Use **Download raw file** no GitHub e abra o HTML no navegador. Os filtros funcionam offline.
- [Resultados em CSV](./Aponta-resultados.csv) · Inclui as observações e os links de cada caso.
- [Roteiro de testes](https://github.com/dmrepositorio/aponta/pull/731/files) · [Validação geral #734](https://github.com/dmrepositorio/aponta/issues/734)

A versão pública omite as capturas de tela para preservar os dados de contas e cadastros. Os testes de login social ficaram inconclusivos por falta de credenciais OAuth de teste.

## Casos encaminhados para correção

| Teste | Resultado | Cenário | Correção |
| --- | --- | --- | --- |
| [#736](https://github.com/dmrepositorio/aponta/issues/736) | Reprovado | Entrar com e-mail e senha corretos | [#892](https://github.com/dmrepositorio/aponta/issues/892) |
| [#739](https://github.com/dmrepositorio/aponta/issues/739) | Reprovado | Login de usuário inativo | [#910](https://github.com/dmrepositorio/aponta/issues/910) |
| [#746](https://github.com/dmrepositorio/aponta/issues/746) | Inconclusivo | Login social com conta existente | [#911](https://github.com/dmrepositorio/aponta/issues/911) |
| [#747](https://github.com/dmrepositorio/aponta/issues/747) | Inconclusivo | Login social sem conta no Aponta | [#912](https://github.com/dmrepositorio/aponta/issues/912) |
| [#748](https://github.com/dmrepositorio/aponta/issues/748) | Inconclusivo | Mensagem de espera do login pelo GitHub | [#913](https://github.com/dmrepositorio/aponta/issues/913) |
| [#751](https://github.com/dmrepositorio/aponta/issues/751) | Reprovado | Trocar o nome no perfil | [#896](https://github.com/dmrepositorio/aponta/issues/896) |
| [#753](https://github.com/dmrepositorio/aponta/issues/753) | Reprovado | Troca de senha com a senha atual errada | [#897](https://github.com/dmrepositorio/aponta/issues/897) |
| [#761](https://github.com/dmrepositorio/aponta/issues/761) | Reprovado | Menu do Admin | [#893](https://github.com/dmrepositorio/aponta/issues/893) |
| [#762](https://github.com/dmrepositorio/aponta/issues/762) | Reprovado | Menu do Atendente e do Gerente | [#894](https://github.com/dmrepositorio/aponta/issues/894) |
| [#779](https://github.com/dmrepositorio/aponta/issues/779) | Reprovado | Validações do cadastro de cliente | [#920](https://github.com/dmrepositorio/aponta/issues/920) |
| [#780](https://github.com/dmrepositorio/aponta/issues/780) | Reprovado | Excluir cliente com vínculos | [#906](https://github.com/dmrepositorio/aponta/issues/906) |
| [#783](https://github.com/dmrepositorio/aponta/issues/783) | Reprovado | Excluir estágio em uso | [#925](https://github.com/dmrepositorio/aponta/issues/925) |
| [#785](https://github.com/dmrepositorio/aponta/issues/785) | Reprovado | Edição simultânea dos vínculos da mesa | [#926](https://github.com/dmrepositorio/aponta/issues/926) |
| [#792](https://github.com/dmrepositorio/aponta/issues/792) | Reprovado | Sair do formulário com alterações | [#898](https://github.com/dmrepositorio/aponta/issues/898) |
| [#793](https://github.com/dmrepositorio/aponta/issues/793) | Reprovado | Abrir chamado com Ticket Pai | [#918](https://github.com/dmrepositorio/aponta/issues/918) |
| [#794](https://github.com/dmrepositorio/aponta/issues/794) | Inconclusivo | Campos de solicitante e agendamento na abertura | [#927](https://github.com/dmrepositorio/aponta/issues/927) |
| [#795](https://github.com/dmrepositorio/aponta/issues/795) | Reprovado | Tipos e tamanho de anexo | [#899](https://github.com/dmrepositorio/aponta/issues/899) |
| [#801](https://github.com/dmrepositorio/aponta/issues/801) | Reprovado | Arrastar cartão no Kanban por estágio | [#928](https://github.com/dmrepositorio/aponta/issues/928) |
| [#811](https://github.com/dmrepositorio/aponta/issues/811) | Inconclusivo | Comentar no chamado | [#901](https://github.com/dmrepositorio/aponta/issues/901) |
| [#812](https://github.com/dmrepositorio/aponta/issues/812) | Inconclusivo | Nota interna | [#902](https://github.com/dmrepositorio/aponta/issues/902) |
| [#813](https://github.com/dmrepositorio/aponta/issues/813) | Inconclusivo | O que o cliente vê no chamado | [#903](https://github.com/dmrepositorio/aponta/issues/903) |
| [#814](https://github.com/dmrepositorio/aponta/issues/814) | Inconclusivo | Cliente comentando no próprio chamado | [#904](https://github.com/dmrepositorio/aponta/issues/904) |
| [#815](https://github.com/dmrepositorio/aponta/issues/815) | Reprovado | Resposta por e-mail vira comentário | [#929](https://github.com/dmrepositorio/aponta/issues/929) |
| [#829](https://github.com/dmrepositorio/aponta/issues/829) | Reprovado | Agenda vinculada a um chamado | [#907](https://github.com/dmrepositorio/aponta/issues/907) |
| [#831](https://github.com/dmrepositorio/aponta/issues/831) | Inconclusivo | Alterar compromisso de outra pessoa | [#924](https://github.com/dmrepositorio/aponta/issues/924) |
| [#832](https://github.com/dmrepositorio/aponta/issues/832) | Reprovado | Cliente na agenda | [#895](https://github.com/dmrepositorio/aponta/issues/895) |
| [#835](https://github.com/dmrepositorio/aponta/issues/835) | Reprovado | Cronômetro sem contrato | [#915](https://github.com/dmrepositorio/aponta/issues/915) |
| [#836](https://github.com/dmrepositorio/aponta/issues/836) | Inconclusivo | Dois cronômetros na mesma agenda | [#923](https://github.com/dmrepositorio/aponta/issues/923) |
| [#838](https://github.com/dmrepositorio/aponta/issues/838) | Inconclusivo | Apontar horas para outra pessoa | [#916](https://github.com/dmrepositorio/aponta/issues/916) |
| [#855](https://github.com/dmrepositorio/aponta/issues/855) | Reprovado | Contratos para o Atendente | [#900](https://github.com/dmrepositorio/aponta/issues/900) |
| [#863](https://github.com/dmrepositorio/aponta/issues/863) | Inconclusivo | Período inválido no faturamento | [#909](https://github.com/dmrepositorio/aponta/issues/909) |
| [#864](https://github.com/dmrepositorio/aponta/issues/864) | Inconclusivo | Faturamento bate com os apontamentos | [#917](https://github.com/dmrepositorio/aponta/issues/917) |
| [#865](https://github.com/dmrepositorio/aponta/issues/865) | Inconclusivo | Relatórios do Cliente Master | [#905](https://github.com/dmrepositorio/aponta/issues/905) |
| [#866](https://github.com/dmrepositorio/aponta/issues/866) | Reprovado | Custo por técnico com casas decimais demais | [#908](https://github.com/dmrepositorio/aponta/issues/908) |
| [#868](https://github.com/dmrepositorio/aponta/issues/868) | Reprovado | Pasta e artigo público | [#921](https://github.com/dmrepositorio/aponta/issues/921) |
| [#869](https://github.com/dmrepositorio/aponta/issues/869) | Reprovado | Artigo privado compartilhado com um cliente | [#922](https://github.com/dmrepositorio/aponta/issues/922) |
| [#881](https://github.com/dmrepositorio/aponta/issues/881) | Reprovado | E-mails do chamado para o cliente | [#919](https://github.com/dmrepositorio/aponta/issues/919) |
| [#891](https://github.com/dmrepositorio/aponta/issues/891) | Reprovado | Cliente pedindo o cofre pelo MCP | [#914](https://github.com/dmrepositorio/aponta/issues/914) |

## Todos os casos por módulo

Abra o módulo para consultar os resultados e as observações de cada cenário.

<details>
<summary>Acesso · 9 de 14 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#736](https://github.com/dmrepositorio/aponta/issues/736) | Entrar com e-mail e senha corretos | Reprovado · [#892](https://github.com/dmrepositorio/aponta/issues/892) | O login abriu Tickets em Kanban. O menu mostrou o e-mail do Atendente, mesmo aberto. O cadastro identifica o atendente como Seed Agent. O critério exige o nome e menciona a lista. |
| [#737](https://github.com/dmrepositorio/aponta/issues/737) | Senha errada no login | Aprovado | A mensagem “E-mail ou senha inválidos.” apareceu e o foco voltou ao campo de senha. |
| [#738](https://github.com/dmrepositorio/aponta/issues/738) | Limite de tentativas de login | Aprovado | Seis tentativas em 15 segundos na base isolada. A sexta mostrou o aviso de espera. A senha correta funcionou após um minuto. |
| [#739](https://github.com/dmrepositorio/aponta/issues/739) | Login de usuário inativo | Reprovado · [#910](https://github.com/dmrepositorio/aponta/issues/910) | A conta inativa foi bloqueada com aviso genérico. A conta foi reativada ao final. |
| [#740](https://github.com/dmrepositorio/aponta/issues/740) | Validações do cadastro em /register | Aprovado | A senha abc deixou quatro requisitos pendentes. A confirmação diferente e o e-mail já cadastrado geraram os avisos esperados. |
| [#741](https://github.com/dmrepositorio/aponta/issues/741) | Cadastrar usuário e enviar convite | Aprovado | O Admin cadastrou Convite UAT como Atendente. A conta ficou com Convite pendente e o convite chegou à caixa SMTP local. |
| [#742](https://github.com/dmrepositorio/aponta/issues/742) | Definir a senha pelo link do convite | Aprovado | O código foi removido do endereço. O formulário confirmou Senha definida, a conta entrou e o cadastro passou a Ativo. |
| [#743](https://github.com/dmrepositorio/aponta/issues/743) | Reusar o link do convite | Aprovado | O link já usado foi rejeitado ao tentar definir a senha. No convite novo, F5 solicitou reabrir o link recebido por e-mail. |
| [#744](https://github.com/dmrepositorio/aponta/issues/744) | Esqueci minha senha | Aprovado | A mesma confirmação apareceu nos dois pedidos. A caixa local registrou uma mensagem para o e-mail cadastrado e nenhuma para o inexistente. |
| [#745](https://github.com/dmrepositorio/aponta/issues/745) | Reenviar convite anula o anterior | Aprovado | Dois convites chegaram ao destinatário. O primeiro foi recusado ao definir a senha e o segundo confirmou a definição. |
| [#746](https://github.com/dmrepositorio/aponta/issues/746) | Login social com conta existente | Inconclusivo · [#911](https://github.com/dmrepositorio/aponta/issues/911) | A flag social foi habilitada na cópia local. Sem credenciais OAuth de teste, a tela não ofereceu Google ou GitHub. Configurar provedor de homologação e repetir com conta ativa de mesmo e-mail, conferindo que não haja duplicação. |
| [#747](https://github.com/dmrepositorio/aponta/issues/747) | Login social sem conta no Aponta | Inconclusivo · [#912](https://github.com/dmrepositorio/aponta/issues/912) | Sem provedor Google configurado no ambiente local, não foi possível usar uma identidade sem cadastro. Preparar OAuth de teste e confirmar a negativa sem criação de usuário. |
| [#748](https://github.com/dmrepositorio/aponta/issues/748) | Mensagem de espera do login pelo GitHub | Inconclusivo · [#913](https://github.com/dmrepositorio/aponta/issues/913) | Com a flag ligada mas sem credenciais do aplicativo GitHub, a opção não apareceu. Configurar o provedor de teste e observar o nome exibido durante o retorno do login. |
| [#749](https://github.com/dmrepositorio/aponta/issues/749) | Sair do sistema | Aprovado | Sair, voltar pelo navegador e abrir /tickets levaram à tela de login. |

</details>

<details>
<summary>Minha conta · 7 de 9 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#751](https://github.com/dmrepositorio/aponta/issues/751) | Trocar o nome no perfil | Reprovado · [#896](https://github.com/dmrepositorio/aponta/issues/896) | O perfil preservou Atendente UAT, mas o menu manteve o e-mail. Nome original restaurado. |
| [#752](https://github.com/dmrepositorio/aponta/issues/752) | E-mail já usado por outra conta | Aprovado | O sistema recusou o e-mail do Admin. Após recarregar, o endereço original permaneceu. |
| [#753](https://github.com/dmrepositorio/aponta/issues/753) | Troca de senha com a senha atual errada | Reprovado · [#897](https://github.com/dmrepositorio/aponta/issues/897) | Duas tentativas com senha atual incorreta levaram ao login sem o aviso exigido. A senha original ainda funcionou. |
| [#754](https://github.com/dmrepositorio/aponta/issues/754) | Trocar a senha derruba as outras sessões | Aprovado | A troca de senha preservou a primeira sessão. Na segunda janela isolada, abrir Conhecimentos redirecionou para o login. |
| [#755](https://github.com/dmrepositorio/aponta/issues/755) | Ativar o segundo fator | Aprovado | Um autenticador local leu o QR da tela. O download continha dez códigos e Concluir ficou desabilitado até a confirmação de guarda. Status Ativado. Dados sensíveis ocultos. |
| [#756](https://github.com/dmrepositorio/aponta/issues/756) | Entrar com o segundo fator | Aprovado | A etapa adicional recusou 000000 com Código inválido. Um código novo do autenticador local permitiu entrar. |
| [#757](https://github.com/dmrepositorio/aponta/issues/757) | Entrar com código de recuperação | Aprovado | O primeiro uso do código de recuperação abriu Tickets. A reutilização do mesmo código foi recusada após sair e entrar novamente. |
| [#758](https://github.com/dmrepositorio/aponta/issues/758) | Admin desativa o segundo fator de outro usuário | Aprovado | O Admin confirmou a desativação na aba Segurança. Em seguida o Cliente UAT entrou só com a senha, sem desafio adicional. |
| [#759](https://github.com/dmrepositorio/aponta/issues/759) | Gerar, usar e revogar token de API | Aprovado | A tela confirmou a cópia e mostrou Nunca usado. O token funcionou no MCP, registrou uso e foi recusado após revogação. O valor foi ocultado. |

</details>

<details>
<summary>Perfis e permissões · 8 de 10 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#761](https://github.com/dmrepositorio/aponta/issues/761) | Menu do Admin | Reprovado · [#893](https://github.com/dmrepositorio/aponta/issues/893) | Clientes, Mesa e Auditoria apareceram. Liberações ficou ausente. A barra lateral exige permissão explícita para liberar apontamentos. Conferir se o requisito vale para o Admin padrão antes de alterar permissões. Apenas o modo padrão foi testado. |
| [#762](https://github.com/dmrepositorio/aponta/issues/762) | Menu do Atendente e do Gerente | Reprovado · [#894](https://github.com/dmrepositorio/aponta/issues/894) | Gerente sem Mesa no menu, apesar do acesso direto. |
| [#763](https://github.com/dmrepositorio/aponta/issues/763) | Menu do Cliente Master | Aprovado | O Cliente Master viu apenas os seis módulos previstos. |
| [#764](https://github.com/dmrepositorio/aponta/issues/764) | Menu do Cliente | Aprovado | O Cliente viu Tickets, Conhecimentos e Configurações. |
| [#765](https://github.com/dmrepositorio/aponta/issues/765) | Cliente digitando endereços restritos | Aprovado | Usuários, Clientes e Cofre recusaram o acesso direto sem exibir dados. |
| [#766](https://github.com/dmrepositorio/aponta/issues/766) | Cliente abrindo chamado de outra empresa | Aprovado | A conta Cliente UAT recebeu a mensagem de acesso negado ao abrir o endereço do AP-2026-0003, da outra empresa. Sessões separadas no Chrome. |
| [#767](https://github.com/dmrepositorio/aponta/issues/767) | Cliente Master vê os chamados da própria empresa | Aprovado | O Master viu AP-2026-0002, da sua empresa. AP-2026-0003 ficou fora da lista. |
| [#768](https://github.com/dmrepositorio/aponta/issues/768) | Proteções do grupo Administrador | Aprovado | Com a autorização exclusiva por permissões ligada e desligada, o grupo Administrador resistiu à exclusão e à retirada da permissão essencial Gerenciar usuários. Ambas as mensagens esperadas foram exibidas. |
| [#769](https://github.com/dmrepositorio/aponta/issues/769) | Dar uma permissão nova a um grupo | Aprovado | Usei uma cópia isolada do grupo Atendente com uma conta dedicada. O diálogo listou a permissão adicionada. Após novo login, no modo padrão a conta passou a ver Liberações. Com a flag ligada, a permissão financeira liberou o valor antes mascarado do contrato. As concessões temporárias foram retiradas. |
| [#770](https://github.com/dmrepositorio/aponta/issues/770) | Admin não inativa a si mesmo | Aprovado | Inativar ficou desabilitado. O texto de ajuda do botão foi “Você não pode inativar a si mesmo.” |

</details>

<details>
<summary>Usuários · 4 de 4 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#772](https://github.com/dmrepositorio/aponta/issues/772) | Validações do cadastro de usuário | Aprovado | Nome vazio gerou o aviso obrigatório. Após selecionar o tipo Atendente, o e-mail repetido foi recusado no campo. |
| [#773](https://github.com/dmrepositorio/aponta/issues/773) | Aviso ao trocar o tipo de usuário | Aprovado | A troca de Cliente para Atendente avisou que os grupos vinculados permanecem. Saí sem salvar. |
| [#774](https://github.com/dmrepositorio/aponta/issues/774) | Convite com a flag desligada | Aprovado | Na aba Segurança do Atendente, o Admin viu o aviso de que convites e redefinições ainda não foram ativados. |
| [#775](https://github.com/dmrepositorio/aponta/issues/775) | Inativar e reativar em lote | Aprovado | O Admin confirmou a inativação de dois usuários. Ambos ficaram inativos e voltaram a Ativo após reativação em lote. |

</details>

<details>
<summary>Grupos · 2 de 2 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#776](https://github.com/dmrepositorio/aponta/issues/776) | Criar grupo de atendentes | Aprovado | Sem nome, apareceu Informe o nome. O Grupo UAT foi criado e manteve os vínculos a Cliente UAT, General Support e a uma conta de Atendente dedicada após reabrir a tela. |
| [#777](https://github.com/dmrepositorio/aponta/issues/777) | Excluir grupo de atendentes | Aprovado | O alerta de exclusão avisou que o membro ficaria sem grupo e que os vínculos seriam removidos. O grupo de teste saiu da lista e apareceu Grupo excluído. |

</details>

<details>
<summary>Clientes · 2 de 4 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#778](https://github.com/dmrepositorio/aponta/issues/778) | Cadastrar cliente por CNPJ | Aprovado | Consultar e Abrir Cadastro trouxe o CNPJ, nome fantasia e razão social da Receita no formulário. Usei o CNPJ público do Banco do Brasil como referência na base local. |
| [#779](https://github.com/dmrepositorio/aponta/issues/779) | Validações do cadastro de cliente | Reprovado · [#920](https://github.com/dmrepositorio/aponta/issues/920) | O CNPJ de 13 dígitos e a duplicidade geraram as mensagens previstas. Para vencimento 32, a validação nativa do Chrome bloqueou o envio com “O valor deve ser menor ou igual a 31.”, sem o aviso do roteiro que explica o intervalo de 1 a 31. |
| [#780](https://github.com/dmrepositorio/aponta/issues/780) | Excluir cliente com vínculos | Reprovado · [#906](https://github.com/dmrepositorio/aponta/issues/906) | A exclusão foi bloqueada, mas a orientação cita Relacionamentos. A aba real é Mesas e grupos. |
| [#781](https://github.com/dmrepositorio/aponta/issues/781) | Excluir cliente sem vínculos | Aprovado | Cadastrei Excluir UAT com endereço e contato. A confirmação avisou que ambos seriam apagados e a lista final não mostrou mais o cliente. |

</details>

<details>
<summary>Mesas · 2 de 4 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#782](https://github.com/dmrepositorio/aponta/issues/782) | Criar e duplicar mesa | Aprovado | A nova Mesa UAT exibiu as 12 abas previstas. Duplicar preencheu somente o nome com o sufixo de cópia. A cópia não foi salva. |
| [#783](https://github.com/dmrepositorio/aponta/issues/783) | Excluir estágio em uso | Reprovado · [#925](https://github.com/dmrepositorio/aponta/issues/925) | Na mesa isolada Tic Atendimento, Etapa permitida possuía o chamado AP-2099-0783. A exclusão foi recusada com “Não foi possível salvar. Tente novamente.” em vez da orientação de estágio em uso. |
| [#784](https://github.com/dmrepositorio/aponta/issues/784) | Excluir mesa com chamados | Aprovado | Em mesa isolada Tic Exclusao 784, o Admin abriu AP-2026-0008. A exclusão foi recusada com “0 excluídas, 1 falhou” e “Internal server error”. A mesa permaneceu e o chamado foi reaberto para consulta. Cumpriu o critério de recusa, mas a mensagem é genérica. |
| [#785](https://github.com/dmrepositorio/aponta/issues/785) | Edição simultânea dos vínculos da mesa | Reprovado · [#926](https://github.com/dmrepositorio/aponta/issues/926) | Duas abas administrativas abertas antes das mudanças na mesa isolada Tic Atendimento. A primeira vinculou Tic Alpha e a segunda Tic Beta. Ambas informaram sucesso. Ao reabrir, apenas Tic Beta e o vínculo original permaneceram. A alteração da primeira aba foi perdida. |

</details>

<details>
<summary>Tarefas agendadas · 2 de 2 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#786](https://github.com/dmrepositorio/aponta/issues/786) | Editar o cron de uma tarefa agendada | Aprovado | O cron de quatro campos foi recusado. O de cinco foi salvo e o botão sem alteração indicou Sem alterações para salvar. O cron anterior foi restaurado. |
| [#787](https://github.com/dmrepositorio/aponta/issues/787) | Desativar e reativar tarefa agendada | Aprovado | A tarefa pediu confirmação, ficou desativada e voltou a mostrar a data da próxima execução após a reativação. |

</details>

<details>
<summary>Tickets · 12 de 17 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#789](https://github.com/dmrepositorio/aponta/issues/789) | Abrir chamado pelo catálogo | Aprovado | Ajustes / Configurações Gerais preencheu título bloqueado, mesa General Support e prioridade Média. AP-2026-0002 abriu como Aberto. E-mail condicional fora do escopo local, sem SMTP. |
| [#790](https://github.com/dmrepositorio/aponta/issues/790) | Chamado não catalogado sem título e descrição | Aprovado | O formulário vazio exigiu título, descrição e mesa. |
| [#791](https://github.com/dmrepositorio/aponta/issues/791) | Salvar e criar novo | Aprovado | Salvar e criar novo exibiu “Chamado criado.” e limpou o formulário. |
| [#792](https://github.com/dmrepositorio/aponta/issues/792) | Sair do formulário com alterações | Reprovado · [#898](https://github.com/dmrepositorio/aponta/issues/898) | Com apenas o título preenchido, Esc apagou o texto sem pedir confirmação. Reproduzido duas vezes. |
| [#793](https://github.com/dmrepositorio/aponta/issues/793) | Abrir chamado com Ticket Pai | Reprovado · [#918](https://github.com/dmrepositorio/aponta/issues/918) | Ao selecionar AP-2026-0007 como pai e criar um chamado como Atendente, apareceu “O chamado não foi vinculado ao ticket pai.” O detalhe confirmou que o novo chamado permaneceu sem vínculo. |
| [#794](https://github.com/dmrepositorio/aponta/issues/794) | Campos de solicitante e agendamento na abertura | Inconclusivo · [#927](https://github.com/dmrepositorio/aponta/issues/927) | No chamado AP-2026-0012, o Atendente selecionou Cliente UAT como empresa. As buscas de Solicitante por Cliente UAT e Seguidores por Seed Admin não trouxeram opções. Foi informada data em Agendar Ticket, mas o detalhe não mostrou esses campos. O roteiro trata a não persistência como limitação conhecida. Falta validar com usuários elegíveis nos dois seletores. |
| [#795](https://github.com/dmrepositorio/aponta/issues/795) | Tipos e tamanho de anexo | Reprovado · [#899](https://github.com/dmrepositorio/aponta/issues/899) | Só o PDF de 2 MB foi salvo. O PDF de 11 MB e o texto inerte com extensão .exe foram recusados sem explicação específica. |
| [#796](https://github.com/dmrepositorio/aponta/issues/796) | Mesa que exige anexo | Aprovado | A Mesa UAT exigiu ao menos um arquivo, com a mensagem do roteiro. A exigência foi retirada ao final. |
| [#797](https://github.com/dmrepositorio/aponta/issues/797) | Mesa inativa | Aprovado | Com a Mesa UAT inativa, ela desapareceu do seletor de mesas na abertura. A mesa foi reativada. |
| [#798](https://github.com/dmrepositorio/aponta/issues/798) | Atalhos da lista de tickets | Aprovado | Meus retornou um chamado. Não atendidos, Vencidos e Pausados retornaram zero, cada um com etiqueta própria, substituindo a anterior. Redefinir restaurou o chamado. |
| [#799](https://github.com/dmrepositorio/aponta/issues/799) | Lista do cliente | Aprovado | Lista do Cliente sem Kanban, Meus ou Não atendidos. |
| [#800](https://github.com/dmrepositorio/aponta/issues/800) | Preferências da lista em outro navegador | Aprovado | Na primeira sessão, o Atendente agrupou por Prioridade, ordenou por Título e ocultou Origem. Após novo login em contexto anônimo, os grupos, a ordem das linhas e as colunas coincidiram. Origem, agrupamento e ordenação por Número foram restaurados. |
| [#801](https://github.com/dmrepositorio/aponta/issues/801) | Arrastar cartão no Kanban por estágio | Reprovado · [#928](https://github.com/dmrepositorio/aponta/issues/928) | Na mesa isolada Tic Atendimento, o Atendente arrastou AP-2026-0006 de Entrada Tic para Etapa restrita. A coluna inválida ficou esmaecida e o cartão voltou à origem, mas a mensagem “Transição de estágio não permitida para este chamado.” não apareceu em duas tentativas. |
| [#802](https://github.com/dmrepositorio/aponta/issues/802) | Coluna recolhida do Kanban | Aprovado | A coluna Resolvido expandiu e permaneceu aberta após recarregar o Kanban. |
| [#803](https://github.com/dmrepositorio/aponta/issues/803) | Validações da busca avançada | Aprovado | A busca vazia exigiu um filtro. De 20/12/2026 até 19/12/2026, a tela avisou que a data final não pode ser anterior à inicial. |
| [#804](https://github.com/dmrepositorio/aponta/issues/804) | Busca por texto da descrição | Aprovado | A busca por xilofoneuat, presente apenas na descrição, encontrou AP-2026-0004. |
| [#805](https://github.com/dmrepositorio/aponta/issues/805) | Busca avançada do Cliente Master | Aprovado | A busca do Master trouxe Solicitante e ocultou Cliente e Atendente. |

</details>

<details>
<summary>Atendimento · 9 de 14 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#807](https://github.com/dmrepositorio/aponta/issues/807) | Atribuir chamado | Aprovado | O Atendente atribuiu AP-2026-0007 a Seed Agent e viu a confirmação. O SMTP local recebeu a notificação no endereço do atendente. |
| [#808](https://github.com/dmrepositorio/aponta/issues/808) | Status permitidos a partir de Aberto | Aprovado | Além do estado atual Aberto, o seletor ofereceu Em Andamento e Escalonado. |
| [#809](https://github.com/dmrepositorio/aponta/issues/809) | Pausar o SLA aguardando o cliente | Aprovado | Aguardando Cliente pausou os selos de SLA e disparou o aviso no SMTP local. O problema de idioma está registrado no teste #881. |
| [#810](https://github.com/dmrepositorio/aponta/issues/810) | Resolver o chamado | Aprovado | O Atendente confirmou o diálogo de resolução em AP-2026-0006 e viu Status alterado para Resolvido. |
| [#811](https://github.com/dmrepositorio/aponta/issues/811) | Comentar no chamado | Inconclusivo · [#901](https://github.com/dmrepositorio/aponta/issues/901) | Ctrl+Enter vazio exigiu comentário. A resposta enviada apareceu como Equipe. Recebimento de e-mail não verificado. |
| [#812](https://github.com/dmrepositorio/aponta/issues/812) | Nota interna | Inconclusivo · [#902](https://github.com/dmrepositorio/aponta/issues/902) | A nota interna ficou identificada na conversa do Atendente. Sem caixa de teste para validar a ausência de envio. |
| [#813](https://github.com/dmrepositorio/aponta/issues/813) | O que o cliente vê no chamado | Inconclusivo · [#903](https://github.com/dmrepositorio/aponta/issues/903) | Só as duas abas esperadas apareceram. A comunicação falhou ao carregar nos dois modos, impedindo verificar a separação entre resposta pública e nota interna. |
| [#814](https://github.com/dmrepositorio/aponta/issues/814) | Cliente comentando no próprio chamado | Inconclusivo · [#904](https://github.com/dmrepositorio/aponta/issues/904) | O cliente viu o campo, mas a publicação falhou. O roteiro pede registro e decisão de produto. |
| [#815](https://github.com/dmrepositorio/aponta/issues/815) | Resposta por e-mail vira comentário | Reprovado · [#929](https://github.com/dmrepositorio/aponta/issues/929) | Duas respostas sintéticas ao aviso do AP-2026-0007 foram recebidas em caixa IMAP local. Quando a mensagem sem protocolo veio primeiro, a resposta válida não apareceu no chamado. Invertendo a ordem, o comentário público apareceu sem citação. Após mais de um ciclo, os dois e-mails continuavam sem marca de leitura e o último comando registrado foi UID FETCH. Revisar o processamento do lote em apps/api/src/mail/imap.service.ts e repetir nas duas ordens, verificando que cada resposta válida seja incluída uma única vez. |
| [#816](https://github.com/dmrepositorio/aponta/issues/816) | Checklist de pré-resolução | Aprovado | O checklist Pré-resolução persistiu com Revisar pendência depois de criar duas tarefas, remover Checar escopo e recarregar. |
| [#817](https://github.com/dmrepositorio/aponta/issues/817) | Remover anexo de outra pessoa | Aprovado | Cliente UAT anexou um PDF a AP-2026-0006. O Atendente removeu o anexo, conforme REMOVE_TICKET_ATTACHMENTS no grupo padrão. Perfis em sessões independentes. |
| [#818](https://github.com/dmrepositorio/aponta/issues/818) | Excluir chamado | Aprovado | Após vincular o Gerente à mesa General Support, ele confirmou e excluiu AP-2026-0010 sem apontamentos. A exclusão de AP-2026-0007 foi recusada com o aviso previsto por ser um chamado aberto pelo cliente. |
| [#819](https://github.com/dmrepositorio/aponta/issues/819) | Admin sem o botão de excluir | Aprovado | O Admin abriu o chamado de exemplo AP-2026-0001 sem a opção Excluir ticket. |
| [#820](https://github.com/dmrepositorio/aponta/issues/820) | Reabrir chamado fechado | Aprovado | Em AP-2026-0006, Resolvido passou para Fechado após confirmação. A mesa isolada não ofereceu a transição de volta para Aberto neste perfil. |

</details>

<details>
<summary>Avaliação · 5 de 5 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#822](https://github.com/dmrepositorio/aponta/issues/822) | Abrir o link de avaliação | Aprovado | O link recebido no SMTP local após resolver AP-2026-0006 abriu cinco estrelas e comentário opcional em contexto anônimo do Chrome. Foi usada a mesa isolada Tic Atendimento com avaliação ativa. |
| [#823](https://github.com/dmrepositorio/aponta/issues/823) | Enviar a avaliação | Aprovado | O envio de quatro estrelas com comentário exibiu o agradecimento. O mesmo link aberto de novo informou que o chamado já foi avaliado. |
| [#824](https://github.com/dmrepositorio/aponta/issues/824) | Link de avaliação inválido | Aprovado | O endereço /avaliar/codigoinventado123 exibiu “Link inválido”. |
| [#825](https://github.com/dmrepositorio/aponta/issues/825) | Alterar a nota dentro do chamado | Aprovado | Em novo chamado do Cliente UAT, a avaliação feita pelo link público foi editada em Alterar Nota. Após salvar e recarregar, o indicador mostrou Nota 5 de 5 em vez de 4. |
| [#826](https://github.com/dmrepositorio/aponta/issues/826) | Avaliar chamado de outra pessoa | Aprovado | Ao reabrir AP-2026-0006 como Atendente após a resolução, o formulário de avaliação do cliente não apareceu. |

</details>

<details>
<summary>Agenda · 2 de 5 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#828](https://github.com/dmrepositorio/aponta/issues/828) | Validações do compromisso | Aprovado | A agenda exigiu título e recusou o término às 08h para início às 09h do mesmo dia. |
| [#829](https://github.com/dmrepositorio/aponta/issues/829) | Agenda vinculada a um chamado | Reprovado · [#907](https://github.com/dmrepositorio/aponta/issues/907) | Título e organização corretos. A grade exibiu 06h–08h em vez de 09h–11h após salvar e recarregar, inclusive com o navegador no fuso de Brasília. A divergência de horário motivou a reprovação. |
| [#830](https://github.com/dmrepositorio/aponta/issues/830) | Férias nas vistas da agenda | Aprovado | Registrei FeriasUAT830 para 20/12 e confirmei sua presença no mês, semana, dia e lista. Removi a ocorrência da base local após a verificação. |
| [#831](https://github.com/dmrepositorio/aponta/issues/831) | Alterar compromisso de outra pessoa | Inconclusivo · [#924](https://github.com/dmrepositorio/aponta/issues/924) | Criei VisitaUAT831 como Gerente para o dia 20. A agenda do Atendente mostrou apenas o filtro do próprio usuário, sem a visita do Gerente na mesma semana. Não foi possível selecionar o compromisso para tentar a edição. Validar o escopo de visualização do perfil antes de repetir. |
| [#832](https://github.com/dmrepositorio/aponta/issues/832) | Cliente na agenda | Reprovado · [#895](https://github.com/dmrepositorio/aponta/issues/895) | Novo Agendamento abriu o formulário do Cliente Master. Nenhum compromisso foi salvo. |

</details>

<details>
<summary>Apontamentos · 12 de 15 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#834](https://github.com/dmrepositorio/aponta/issues/834) | Cronômetro: iniciar e parar | Aprovado | Com contrato único elegível selecionado automaticamente, o contador passou de 00:00:00 a 00:01:02. Depois de parar, a tela de Apontamentos exibiu o botão com título Abrir apontamento com estes horários no pré-apontamento das 17h38. |
| [#835](https://github.com/dmrepositorio/aponta/issues/835) | Cronômetro sem contrato | Reprovado · [#915](https://github.com/dmrepositorio/aponta/issues/915) | No AP-2026-0002, com agenda vigente e um único contrato elegível, o Atendente clicou em Iniciar apontamento sem selecionar contrato. O cronômetro iniciou e exibiu Parar, sem pedir seleção. Alinhar a exigência do teste com a escolha automática de contrato único. |
| [#836](https://github.com/dmrepositorio/aponta/issues/836) | Dois cronômetros na mesma agenda | Inconclusivo · [#923](https://github.com/dmrepositorio/aponta/issues/923) | Uma segunda aba do chamado já mostrou o cronômetro ativo, com Parar em vez de Iniciar. Não foi possível tentar nova partida nem verificar a mensagem de duplicidade. Rever a pré-condição do roteiro para duas abas. |
| [#837](https://github.com/dmrepositorio/aponta/issues/837) | Validações do lançamento manual | Aprovado | O formulário recusou a falta de descrição e o término anterior ao início. Nenhum lançamento foi enviado. O seletor de contratos ficou sem opções elegíveis. |
| [#838](https://github.com/dmrepositorio/aponta/issues/838) | Apontar horas para outra pessoa | Inconclusivo · [#916](https://github.com/dmrepositorio/aponta/issues/916) | No lançamento manual, o Atendente vê Você está apontando como e seu próprio e-mail. Não encontrou seletor de técnico para testar a tentativa em nome do Gerente. Alinhar o roteiro à restrição da tela ou disponibilizar cenário de validação. |
| [#839](https://github.com/dmrepositorio/aponta/issues/839) | Salvar e fechar ticket | Aprovado | Sem transição para estágio final, Salvar e fechar ticket estava desabilitado. Após avançar para o estágio com destino final, o mesmo botão gravou 7 minutos e o chamado passou a Fechado. |
| [#840](https://github.com/dmrepositorio/aponta/issues/840) | Apontamento que avança o estágio | Aprovado | Selecionei Horas Andamento UAT em Próximo Estágio e salvei no AP-2026-0002. A consulta local de conferência confirmou o estágio Horas Andamento UAT e a gravação do lançamento Etapa horas UAT. Foram criados estágios de teste com transições na mesa. |
| [#841](https://github.com/dmrepositorio/aponta/issues/841) | Apontamento fora da janela vira pendente | Aprovado | No AP-2026-0002, o lançamento de ontem às 00h15 fora da janela de agenda gerou o aviso Apontamento enviado para liberação e a linha Pendente de liberação. Foi necessário complementar o histórico de aprovação do contrato local. |
| [#842](https://github.com/dmrepositorio/aponta/issues/842) | Negar liberação | Aprovado | Sem justificativa, o Gerente recebeu Informe o motivo da negação. Ao confirmar com motivo, a pendência de 00h15 sumiu e o lançamento foi estornado. A base local confirmou REJECTED e horário de estorno. |
| [#843](https://github.com/dmrepositorio/aponta/issues/843) | Conceder liberação | Aprovado | O Gerente confirmou a pendência das 01h. A tela exibiu Liberação concedida e o lançamento permaneceu faturável no chamado. A base local confirmou aprovação. |
| [#844](https://github.com/dmrepositorio/aponta/issues/844) | Decidir o próprio apontamento | Aprovado | Após vincular o Gerente UAT à mesa do chamado, o Gerente registrou um lançamento próprio pendente e tentou liberá-lo. A tela recusou com Ninguém decide o próprio apontamento. |
| [#845](https://github.com/dmrepositorio/aponta/issues/845) | Liberações sem permissão | Aprovado | Ao entrar em /releases, o Atendente viu “Você não tem permissão para decidir liberações.” |
| [#846](https://github.com/dmrepositorio/aponta/issues/846) | Sino das liberações | Aprovado | No sino, o Gerente clicou na pendência e chegou a Liberações. O Atendente clicou em Apontamento liberado e chegou ao AP-2026-0002. |
| [#847](https://github.com/dmrepositorio/aponta/issues/847) | Fechamento automático do cronômetro | Aprovado | Cenário acelerado com agenda e cronômetro de 15 minutos já vencidos preparados na base local. O job real fechou às 17h42 e gravou trava LIMIT. A tela mostrou Encerrado automaticamente (limite da agenda) e a captura SMTP registrou Cronômetro encerrado automaticamente: ticket AP-2026-0002. Não houve espera real dos 15 minutos. |
| [#848](https://github.com/dmrepositorio/aponta/issues/848) | Remover apontamento | Aprovado | No lançamento de Gerente UAT não havia ação de exclusão para o Atendente. No próprio lançamento de 08h00, o diálogo nativo pediu Deseja realmente remover este apontamento de horas? A linha saiu e o total diminuiu de 1h11 para 56 min. |

</details>

<details>
<summary>Contratos · 6 de 7 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#850](https://github.com/dmrepositorio/aponta/issues/850) | Validações básicas do contrato | Aprovado | O contrato sem empresa foi recusado. O formulário também impediu o fim da vigência antes do início. |
| [#851](https://github.com/dmrepositorio/aponta/issues/851) | Aprovar contrato sem mesa | Aprovado | A aprovação sem selecionar mesa foi recusada com a orientação prevista. |
| [#852](https://github.com/dmrepositorio/aponta/issues/852) | Trocar a empresa de contrato aprovado | Aprovado | O sistema rejeitou a troca da empresa no contrato aprovado e orientou criar outro contrato. |
| [#853](https://github.com/dmrepositorio/aponta/issues/853) | Aditivo com novas condições | Aprovado | O aditivo foi aceito para 01/01/2027. O histórico manteve R$ 150/h em dezembro e mostrou R$ 165/h em janeiro. Como os valores não apareceram ao expandir o lançamento como Admin padrão, comparei também o valor gravado antes e depois na base local. O lançamento de 01h00 aprovado manteve R$ 0 de excedente dentro da franquia. |
| [#854](https://github.com/dmrepositorio/aponta/issues/854) | Excluir contrato com apontamentos | Aprovado | Ao confirmar a exclusão do Contrato Cliente UAT, a aplicação impediu a remoção e orientou desativar o contrato para preservar o histórico dos apontamentos. |
| [#855](https://github.com/dmrepositorio/aponta/issues/855) | Contratos para o Atendente | Reprovado · [#900](https://github.com/dmrepositorio/aponta/issues/900) | Valores ocultos, mas o botão Novo contrato abriu a criação. Não foi salva nenhuma alteração. |
| [#856](https://github.com/dmrepositorio/aponta/issues/856) | Contratos para o Cliente Master | Aprovado | O Master viu somente o contrato de Cliente UAT. A base tem um único contrato, o que limita a prova de isolamento. |

</details>

<details>
<summary>Dashboard · 3 de 3 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#858](https://github.com/dmrepositorio/aponta/issues/858) | Indicadores do Dashboard | Aprovado | Os cinco atalhos abriram listas filtradas com os mesmos totais do painel. Vencidos 0, Não atendidos 6, Meus 1, Em andamento 0 e Pausados 0. |
| [#859](https://github.com/dmrepositorio/aponta/issues/859) | Pizza de tickets em andamento | Aprovado | A distribuição variou por responsável, mesa, cliente e tipo de recurso. As quatro somas foram 7. |
| [#860](https://github.com/dmrepositorio/aponta/issues/860) | Horas apontadas no Dashboard | Aprovado | Hoje mostrou 2h30, compatíveis com as 2h15 cadastradas hoje pelo seed e o lançamento de 15 minutos criado hoje. A referência é a criação do registro, mesmo com trabalho em data anterior. |

</details>

<details>
<summary>Relatórios · 2 de 6 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#861](https://github.com/dmrepositorio/aponta/issues/861) | Carga de trabalho do Atendente | Aprovado | Somente Seed Agent apareceu, com 2h15. A base tinha um único atendente, o que limita a verificação de isolamento. |
| [#862](https://github.com/dmrepositorio/aponta/issues/862) | Carga de trabalho do Admin | Aprovado | O relatório alternou entre 30 min e 2h15 em ordem crescente e decrescente. O lançamento de controle foi removido. |
| [#863](https://github.com/dmrepositorio/aponta/issues/863) | Período inválido no faturamento | Inconclusivo · [#909](https://github.com/dmrepositorio/aponta/issues/909) | O Gerente com Liberação UAT não viu Faturamento Base. Como controle, o Admin com acesso financeiro recebeu o aviso esperado para dezembro de 2026 até novembro de 2026. |
| [#864](https://github.com/dmrepositorio/aponta/issues/864) | Faturamento bate com os apontamentos | Inconclusivo · [#917](https://github.com/dmrepositorio/aponta/issues/917) | No perfil Gerente UAT, a tela Relatórios apresentou somente Carga de Trabalho, sem Faturamento Base. A pendência foi aprovada, mas não foi possível conferir os totais. Relacionado a #909. |
| [#865](https://github.com/dmrepositorio/aponta/issues/865) | Relatórios do Cliente Master | Inconclusivo · [#905](https://github.com/dmrepositorio/aponta/issues/905) | A única aba de relatório do Master estava vazia. Faltam apontamentos da própria empresa para comparar. |
| [#866](https://github.com/dmrepositorio/aponta/issues/866) | Custo por técnico com casas decimais demais | Reprovado · [#908](https://github.com/dmrepositorio/aponta/issues/908) | O Chrome rejeitou 100,123, mas sugeriu 100,12 ou 100,13 em vez do aviso do roteiro.  A permissão temporária do Admin foi removida. |

</details>

<details>
<summary>Conhecimento · 3 de 5 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#868](https://github.com/dmrepositorio/aponta/issues/868) | Pasta e artigo público | Reprovado · [#921](https://github.com/dmrepositorio/aponta/issues/921) | O Atendente criou a Pasta UAT, mas ao salvar nela o artigo público com tag uat apareceu “Falha ao salvar o artigo. property folderId should not exist”. A falha impede chegar à edição para anexar o PDF no fluxo original. |
| [#869](https://github.com/dmrepositorio/aponta/issues/869) | Artigo privado compartilhado com um cliente | Reprovado · [#922](https://github.com/dmrepositorio/aponta/issues/922) | Ao compartilhar um novo artigo privado apenas com Cliente UAT, o salvamento falhou com “property folderId should not exist”. A marca Interno ao fundo pertence ao artigo de controle criado diretamente para o teste de leitura. |
| [#870](https://github.com/dmrepositorio/aponta/issues/870) | Visibilidade dos artigos para clientes | Aprovado | Usei dois artigos de controle preparados diretamente na base após a falha de criação. Em sessões Chrome separadas, Cliente UAT viu o público e o privado compartilhado. Cliente Outro UAT viu apenas o público. |
| [#871](https://github.com/dmrepositorio/aponta/issues/871) | Editar artigo de outro autor | Aprovado | O Gerente tentou alterar o artigo público de controle do Atendente e recebeu a recusa explícita de que só o autor ou um ADMIN pode editar ou excluir. |
| [#872](https://github.com/dmrepositorio/aponta/issues/872) | Anexo grande no artigo | Aprovado | Na edição de artigo de controle do Atendente, o PDF pequeno foi aceito. Um PDF com mais de 26 MB foi recusado com o aviso do limite de 25 MB. A lista manteve só o arquivo pequeno. |

</details>

<details>
<summary>Cofre · 6 de 6 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#874](https://github.com/dmrepositorio/aponta/issues/874) | Criar pasta e senha gerada | Aprovado | Criei Pasta UAT e gerei uma credencial fictícia. A tela confirmou a geração e o registro ficou salvo na pasta, com usuário e senha ocultos. |
| [#875](https://github.com/dmrepositorio/aponta/issues/875) | Revelar e copiar senha | Aprovado | O Atendente revelou a senha fictícia e ela voltou a ficar oculta após 30 segundos. Os dois comandos de cópia mostraram os avisos esperados. As capturas foram feitas apenas com a senha oculta. |
| [#876](https://github.com/dmrepositorio/aponta/issues/876) | Atendente não gerencia o cofre | Aprovado | Na pasta e na credencial de teste, o Atendente só encontrou ações de consulta e cópia. A tela não ofereceu criação nem edição. |
| [#877](https://github.com/dmrepositorio/aponta/issues/877) | Excluir pasta com senha | Aprovado | O Admin tentou remover Pasta UAT com a credencial. O cofre recusou a remoção com a mensagem prevista. |
| [#878](https://github.com/dmrepositorio/aponta/issues/878) | Auditoria do cofre | Aprovado | A auditoria filtrada pelo dia e Seed Agent retornou os três eventos de revelação e cópia, sem expor a senha. |
| [#879](https://github.com/dmrepositorio/aponta/issues/879) | Cliente no cofre | Aprovado | A rota do cofre recusou o acesso do Master. |

</details>

<details>
<summary>Notificações · 5 de 6 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#881](https://github.com/dmrepositorio/aponta/issues/881) | E-mails do chamado para o cliente | Reprovado · [#919](https://github.com/dmrepositorio/aponta/issues/919) | AP-2026-0007 gerou os avisos de abertura, status e comentário. No SMTP local, tanto o assunto quanto o texto exibiram IN_PROGRESS e PENDING_CUSTOMER em vez de Em Andamento e Aguardando Cliente. |
| [#882](https://github.com/dmrepositorio/aponta/issues/882) | E-mail de atribuição | Aprovado | O SMTP local recebeu na caixa do Atendente o assunto [Aponta] Novo chamado atribuído a você: AP-2026-0007. |
| [#883](https://github.com/dmrepositorio/aponta/issues/883) | Resposta por e-mail sem número do chamado | Aprovado | A resposta sem protocolo foi colocada primeiro na caixa IMAP local. Ela não gerou comentário no AP-2026-0007. Na ordem inversa, somente a resposta com protocolo apareceu. O bloqueio de leitura em lote está registrado no caso #815. |
| [#884](https://github.com/dmrepositorio/aponta/issues/884) | Contador do sino | Aprovado | Criei dez lançamentos pendentes adicionais fora da agenda. O sino do Gerente exibiu 9+. |
| [#885](https://github.com/dmrepositorio/aponta/issues/885) | Clique na notificação | Aprovado | O Gerente recebeu o aviso de lançamento pendente no sino. O clique abriu /releases na pendência do AP-2026-0002. |
| [#886](https://github.com/dmrepositorio/aponta/issues/886) | Marcar todas como lidas | Aprovado | O Gerente acionou Marcar todas como lidas. O indicador 9+ desapareceu e os avisos permaneceram na lista sem marca de não lidos. |

</details>

<details>
<summary>Documentação · 2 de 2 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#888](https://github.com/dmrepositorio/aponta/issues/888) | Busca na documentação | Aprovado | Cofre de Senhas apareceu na busca. O termo inexistente retornou “Nenhuma seção encontrada”. |
| [#889](https://github.com/dmrepositorio/aponta/issues/889) | Abrir seção direto pelo endereço | Aprovado | A abertura direta de /docs#mcp posicionou a tela em “MCP — Conectando Assistentes de IA”. |

</details>

<details>
<summary>MCP · 1 de 2 aprovados</summary>

| Teste | Cenário | Resultado | Observação |
| --- | --- | --- | --- |
| [#890](https://github.com/dmrepositorio/aponta/issues/890) | Lista de chamados pelo MCP | Aprovado | A chamada list_tickets pelo cliente MCP local retornou os mesmos cinco protocolos da lista do Atendente, de AP-2026-0001 a AP-2026-0005. A comparação usou uma cópia isolada da base. |
| [#891](https://github.com/dmrepositorio/aponta/issues/891) | Cliente pedindo o cofre pelo MCP | Reprovado · [#914](https://github.com/dmrepositorio/aponta/issues/914) | Com token do Cliente UAT, list_vault_credentials chamou GET /api/vault e recebeu HTTP 404. A API lista credenciais em /api/vault/credentials. Nenhuma senha foi exibida, mas o erro de rota não demonstra recusa por perfil. Alinhar a rota e confirmar o bloqueio do cliente com controle positivo de um perfil autorizado. |

</details>
