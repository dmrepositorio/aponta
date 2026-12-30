# Roteiro de testes do usuário

Este roteiro valida o Aponta inteiro pelos olhos de quem usa: o administrador, a equipe de atendimento e o cliente. Cada caso diz quem testa, o que fazer e o que a tela deve mostrar. As mensagens entre aspas são as que o sistema exibe hoje, para você comparar com o que aparece.

O aceite de uma entrega é seu e vem depois da publicação (`docs/delivery/WORKFLOW.md`). Use este roteiro para o aceite do sistema inteiro e, numa entrega, só para as seções que ela toca.

## Situação em 29/12/2026

Os 142 casos da [rodada original](https://github.com/dmrepositorio/aponta/issues/734) foram encerrados, inclusive os que falharam ou ficaram bloqueados. Dos 38 retornos abertos a partir da rodada, seis foram concluídos e 32 seguem abertos. A coluna Resultado fica livre para a próxima execução.

### Correções publicadas para reteste

| Caso original | Correção | PR | O que conferir |
|---|---|---|---|
| [UT-TIC-04](https://github.com/dmrepositorio/aponta/issues/792) | [#898](https://github.com/dmrepositorio/aponta/issues/898) | [#1001](https://github.com/dmrepositorio/aponta/pull/1001) | Esc preserva o título ao continuar editando. |
| [UT-CLI-03](https://github.com/dmrepositorio/aponta/issues/780) | [#906](https://github.com/dmrepositorio/aponta/issues/906) | [#932](https://github.com/dmrepositorio/aponta/pull/932) | A orientação de desvínculo cita a aba correta. |
| [UT-AGE-02](https://github.com/dmrepositorio/aponta/issues/829) | [#907](https://github.com/dmrepositorio/aponta/issues/907) | [#933](https://github.com/dmrepositorio/aponta/pull/933) | A agenda mantém o horário local ao recarregar. |
| [UT-REL-06](https://github.com/dmrepositorio/aponta/issues/866) | [#908](https://github.com/dmrepositorio/aponta/issues/908) | [#937](https://github.com/dmrepositorio/aponta/pull/937) | O formulário explica o limite de duas casas decimais. |
| [UT-TIC-05](https://github.com/dmrepositorio/aponta/issues/793) | [#918](https://github.com/dmrepositorio/aponta/issues/918) | [#1002](https://github.com/dmrepositorio/aponta/pull/1002) | O vínculo com o chamado pai persiste. |
| [UT-MES-04](https://github.com/dmrepositorio/aponta/issues/785) | [#926](https://github.com/dmrepositorio/aponta/issues/926) | [#1073](https://github.com/dmrepositorio/aponta/pull/1073) | A segunda aba recebe o aviso de conflito e mantém o rascunho. |

Os links de retorno na coluna “O que fazer” levam às pendências da rodada original. Verifique o estado atual antes de registrar outra ocorrência.

## Como usar

Marque cada caso na coluna Resultado com OK, Falhou ou Bloqueado. Num caso que falhou, anote o que apareceu, consulte os retornos da rodada e, se ainda não houver um, abra uma issue com o ID do caso no título (por exemplo, `UT-TIC-07: anexo de 26 MB foi aceito`). Bloqueado é quando um caso anterior impediu o teste.

Os casos de uma seção dependem dos anteriores dela. As seções podem rodar em qualquer ordem depois da preparação.

### Onde rodar

Não há staging: o primeiro ambiente de cada mudança é a produção (`docs/delivery/RELEASE.md`). Por isso, prefira rodar o roteiro num ambiente local de teste, subido com `docker-compose.dev.yml` e o seed do projeto. Os casos de exclusão (cliente, mesa, ticket, contrato) e os de convite e segundo fator só devem rodar em produção num cliente de teste criado para isso, nunca em dados reais.

### Funcionalidades ligadas por flag

Parte do sistema fica desligada por padrão e só aparece com a flag ligada no arquivo de ambiente (`FEATURE_<CHAVE>`). Antes de começar, anote quais estão ligadas no ambiente do teste. Os casos de uma funcionalidade desligada ficam como Bloqueado, com o motivo.

| Flag | Padrão | Casos que dependem dela |
|---|---|---|
| `convite-e-redefinicao-usuario` | desligada | UT-ACE-06 a UT-ACE-10, UT-USU-03 |
| `autenticacao-dois-fatores` | desligada | UT-CON-05 a UT-CON-08 |
| `login-social-google`, `login-social-github` | desligadas | UT-ACE-11 a UT-ACE-13 |
| `rbac-permission-only` | desligada | Seção de perfis: rodar uma vez com ela desligada e outra com ela ligada |
| `liberacoes-apontamento` | ligada | UT-APO-08 a UT-APO-13 |
| `fechamento-automatico-cronometro` | ligada | UT-APO-14 |
| `sino-notificacoes` | ligada | UT-NOT-04 a UT-NOT-06 |
| `technical-estimates` | desligada por padrão, ativada em produção pelo [PR #1072](https://github.com/dmrepositorio/aponta/pull/1072) | UT-APO-01 e demais lançamentos com estimativa |
| `ticket-commercial-organization-on-create` | desligada por padrão, ativada em produção pelo [PR #1061](https://github.com/dmrepositorio/aponta/pull/1061) | Atribuição do cliente na abertura |

## Preparação

O seed cria só dois usuários, com as credenciais do ambiente local de teste: `admin@aponta.com` (Administrador) e `agent@aponta.com` (Atendente). Ele também cria as mesas "General Support" e "IT Infrastructure" e o ticket `AP-2026-0001`. Os outros perfis você cria assim:

1. Em `/register`, crie quatro contas: Gerente UAT (`gerente.uat@teste.local`), Cliente Master UAT (`master.uat@teste.local`), Cliente UAT (`cliente.uat@teste.local`) e Cliente Outro UAT (`outro.uat@teste.local`). Toda conta criada ali nasce com o tipo Cliente. Para os casos de e-mail, troque esses endereços por caixas que você consiga ler.
2. Como administrador, em Clientes, cadastre dois clientes: "Cliente UAT" e "Cliente Outro UAT".
3. Em Configurações > Usuários, ajuste cada conta: o Tipo e também o grupo de permissões, porque trocar o tipo não troca o grupo. Gerente UAT vira Gerente de Atendimento. Cliente Master UAT vira Cliente Master do "Cliente UAT". Cliente UAT fica Cliente do "Cliente UAT". Cliente Outro UAT fica Cliente do "Cliente Outro UAT".
4. Em Mesa, vincule a mesa "General Support" aos dois clientes e ao grupo de atendentes do Atendente.
5. Em Contratos, crie um contrato aprovado de "Horas Mensais + Excedente" para o "Cliente UAT", com a mesa "General Support".
6. Crie um grupo de permissões "Liberação UAT" com as chaves que nenhum grupo padrão recebe: Visualizar valores dos tickets, Excluir tickets e as duas de liberação de apontamento (Lançamento e Cronômetro encerrado). Vincule só o Gerente UAT a ele.

Nos casos abaixo, Admin é `admin@aponta.com`, Atendente é `agent@aponta.com` e os demais são as contas UAT.

## Acesso

| ID | Perfil | O que fazer | Resultado esperado | Resultado |
|---|---|---|---|---|
| UT-ACE-01 | Atendente | Entrar com e-mail e senha corretos. [Retorno #892](https://github.com/dmrepositorio/aponta/issues/892) | Abre a lista de Tickets. | |
| UT-ACE-02 | Qualquer | Entrar com a senha errada. | "E-mail ou senha inválidos." e o cursor volta ao campo de senha. | |
| UT-ACE-03 | Qualquer | Errar a senha 6 vezes seguidas em menos de um minuto. | "Muitas tentativas. Aguarde um minuto e tente de novo." | |
| UT-ACE-04 | Cliente Outro UAT, inativado pelo Admin | Tentar entrar. [Retorno #910](https://github.com/dmrepositorio/aponta/issues/910) | Uma mensagem que diga que o usuário está inativo. Hoje a tela mostra "Algo deu errado. Tente novamente." (ver Possíveis defeitos). | |
| UT-ACE-05 | Novo visitante | Em `/register`, tentar uma senha fraca, depois senhas diferentes, depois um e-mail já usado. | Lista de regras da senha marcando o que falta; "As senhas não coincidem."; "Já existe uma conta com este e-mail." | |
| UT-ACE-06 | Admin | Cadastrar um usuário novo em Usuários e enviar o convite. | Usuário aparece como "Convite pendente" e o e-mail de convite chega. | |
| UT-ACE-07 | Convidado | Abrir o link do convite e definir a senha. | O endereço perde o código do link; depois de salvar aparece "Senha definida." e o botão "Ir para o login". | |
| UT-ACE-08 | Convidado | Abrir o mesmo link de novo, e depois apertar F5 na tela do link. | "Link inválido ou expirado." no primeiro caso; "Abra de novo o link recebido por e-mail." no segundo. | |
| UT-ACE-09 | Qualquer | Na tela de login, usar "Esqueci minha senha" com um e-mail cadastrado e com um inexistente. | A mesma mensagem nos dois casos: "Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha." Só o cadastrado recebe e-mail. | |
| UT-ACE-10 | Admin | Reenviar o convite de quem ainda não definiu a senha e testar o link antigo. | O link antigo deixa de valer. | |
| UT-ACE-11 | Atendente | Entrar com Google ou GitHub usando o mesmo e-mail da conta. [Retorno #911](https://github.com/dmrepositorio/aponta/issues/911) | Entra direto, sem criar usuário novo. | |
| UT-ACE-12 | Pessoa sem conta | Entrar com Google ou GitHub. [Retorno #912](https://github.com/dmrepositorio/aponta/issues/912) | "Não há conta no Aponta com esse e-mail. Peça um convite ao administrador." | |
| UT-ACE-13 | Atendente | Entrar pelo GitHub e observar a mensagem de espera. [Retorno #913](https://github.com/dmrepositorio/aponta/issues/913) | A mensagem deve citar o GitHub. Hoje diz "Entrando com o Google…". | |
| UT-ACE-14 | Qualquer | Clicar em "Sair" no menu do usuário e tentar voltar com o botão do navegador. | Volta para o login; as telas internas não abrem. | |

## Minha conta

| ID | Perfil | O que fazer | Resultado esperado | Resultado |
|---|---|---|---|---|
| UT-CON-01 | Atendente | Em Minha Conta > Perfil, trocar o nome e salvar. Recarregar a página. [Retorno #896](https://github.com/dmrepositorio/aponta/issues/896) | O nome novo continua lá e aparece no menu do usuário. | |
| UT-CON-02 | Atendente | Trocar o e-mail para o de outra conta. | "Esse e-mail já está em uso por outra conta." | |
| UT-CON-03 | Atendente | Em Segurança, trocar a senha informando a senha atual errada. [Retorno #897](https://github.com/dmrepositorio/aponta/issues/897) | "Senha atual incorreta." | |
| UT-CON-04 | Atendente, logado em dois navegadores | Trocar a senha no primeiro navegador e usar o sistema no segundo. | O primeiro continua logado; o segundo volta para o login. | |
| UT-CON-05 | Atendente | Ativar o segundo fator: ler o QR code no aplicativo, confirmar o código, guardar os códigos de recuperação. | Só conclui depois de marcar "Guardei estes códigos"; o status passa a "Ativado". | |
| UT-CON-06 | Atendente | Sair e entrar de novo, primeiro com um código errado e depois com o código do aplicativo. | Pede o "Segundo fator"; "Código inválido." no errado; entra com o certo. | |
| UT-CON-07 | Atendente | Entrar usando um código de recuperação e depois tentar o mesmo código de novo. | Entra na primeira vez e é recusado na segunda. | |
| UT-CON-08 | Admin | Em Usuários, desativar o segundo fator do Atendente. | O Atendente volta a entrar só com a senha. | |
| UT-CON-09 | Atendente | Em Tokens de API, gerar um token, copiar e revogar. | Mostra "Nunca usado" antes do uso; depois de revogado o token não funciona mais. | |

## Perfis e permissões

Rode esta seção duas vezes: com a flag `rbac-permission-only` desligada e com ela ligada. O resultado esperado é o mesmo nas duas.

| ID | Perfil | O que fazer | Resultado esperado | Resultado |
|---|---|---|---|---|
| UT-PER-01 | Admin | Conferir o menu lateral. [Retorno #893](https://github.com/dmrepositorio/aponta/issues/893) | Tudo, inclusive Clientes, Mesa, Liberações e Auditoria. | |
| UT-PER-02 | Atendente e Gerente UAT | Conferir o menu lateral. [Retorno #894](https://github.com/dmrepositorio/aponta/issues/894) | Dashboard, Tickets, Chats, Contratos, Relatórios, Agenda, Conhecimentos, Cofre de Senhas e Configurações. O Gerente também deveria ver Mesa (ver Possíveis defeitos). | |
| UT-PER-03 | Cliente Master UAT | Conferir o menu lateral. | Tickets, Contratos, Relatórios, Agenda, Conhecimentos e Configurações. | |
| UT-PER-04 | Cliente UAT | Conferir o menu lateral. | Só Tickets, Conhecimentos e Configurações. | |
| UT-PER-05 | Cliente UAT | Digitar na barra de endereço `/settings/users`, `/organizations` e `/vault`. | "Sem acesso a esta área" ou o equivalente da tela; nenhum dado aparece. | |
| UT-PER-06 | Cliente UAT | Abrir pelo endereço um ticket do "Cliente Outro UAT". | "Falha ao carregar o chamado. Ele pode não existir ou você pode não ter acesso a ele." | |
| UT-PER-07 | Cliente Master UAT | Abrir a lista de Tickets. | Vê os tickets de todos os usuários do "Cliente UAT" e nenhum do "Cliente Outro UAT". | |
| UT-PER-08 | Admin | Em Grupos de permissões, tentar excluir o grupo Administrador e tirar dele a chave Gerenciar usuários. | "O grupo Administrador não pode ser excluído." e "O grupo Administrador não pode perder as permissões essenciais: …" | |
| UT-PER-09 | Admin | Dar ao grupo Atendente uma permissão nova, salvar e conferir o diálogo. Entrar de novo como Atendente. | O diálogo "Salvar permissões" lista a adicionada; o Atendente passa a ter a função liberada. | |
| UT-PER-10 | Admin | Tentar inativar a si mesmo. | "Você não pode inativar a si mesmo." | |

## Cadastros

| ID | Perfil | O que fazer | Resultado esperado | Resultado |
|---|---|---|---|---|
| UT-USU-01 | Admin | Cadastrar um usuário sem nome e depois com um e-mail já usado. | O campo Nome pede preenchimento; "E-mail já cadastrado" no campo de e-mail. | |
| UT-USU-02 | Admin | Trocar o Tipo de um usuário. | Aparece o aviso de que os grupos de permissões não mudam junto. | |
| UT-USU-03 | Admin | Sem a flag de convite, abrir a aba Segurança de um usuário. | "O envio de convites… ainda não foi ativado neste ambiente." | |
| UT-USU-04 | Admin | Inativar dois usuários em lote e reativá-los. | Pede confirmação; o status muda na grade para Inativo e depois Ativo. | |
| UT-GRU-01 | Admin | Criar um grupo de atendentes sem nome e depois com nome; incluir membros, um cliente e uma mesa. | "Informe o nome"; depois "Grupo criado", com membros e acessos salvos. | |
| UT-GRU-02 | Admin | Excluir o grupo criado. | Avisa que os membros ficam sem grupo e os vínculos são removidos; depois "Grupo excluído". | |
| UT-CLI-01 | Admin | Cadastrar um cliente por CNPJ, usando um CNPJ real de teste. | Os dados vêm da Receita e o cadastro abre preenchido. | |
| UT-CLI-02 | Admin | Cadastrar um cliente com CNPJ já usado, CNPJ com 13 dígitos e dia de vencimento 32. [Retorno #920](https://github.com/dmrepositorio/aponta/issues/920) | "Já existe um cliente com este CNPJ.", "CNPJ deve ter 14 dígitos", "Dia de vencimento deve ser entre 1 e 31". | |
| UT-CLI-03 | Admin | Tentar excluir o "Cliente UAT", que tem tickets, mesa e contrato. | A exclusão é recusada, com a lista de vínculos e o que fazer em cada um ("Como resolver: …" ou "inative o cliente"). A orientação das mesas deve citar a aba "Mesas e grupos" no cliente ou "Clientes" na mesa. | |
| UT-CLI-04 | Admin | Excluir um cliente recém-criado, sem vínculos. | Avisa o que será apagado junto (endereços e contatos) e exclui. | |
| UT-MES-01 | Admin | Criar uma mesa só com o nome e depois duplicá-la. | A mesa abre com as abas de configuração; a cópia leva só o nome. | |
| UT-MES-02 | Admin | Na aba Estágio, tentar excluir um estágio que já tem ticket. [Retorno #925](https://github.com/dmrepositorio/aponta/issues/925) | "Estágio em uso não pode ser excluído" | |
| UT-MES-03 | Admin | Excluir uma mesa que tem tickets. | Deve ser recusada ou avisar o que acontece com os tickets. Hoje o código não confere isso: registre o que aconteceu. | |
| UT-MES-04 | Admin, em duas abas | Abrir a mesma mesa com um cliente em duas abas em edição. Adicionar Alpha na primeira e Beta na segunda. Salvar nessa ordem. | A segunda exibe "Vínculos alterados simultaneamente; recarregue a mesa" e mantém Beta no rascunho. Ao recarregar, permanecem o cliente original e Alpha. Adicionar Beta de novo e salvar mantém os três. | |
| UT-TAR-01 | Admin | Em Tarefas agendadas, editar o cron com 4 campos e depois com 5. | "Informe 5 campos: minuto hora dia mês dia-da-semana." e depois "Cron salvo." | |
| UT-TAR-02 | Admin | Desativar e reativar a tarefa "Fechamento automático de cronômetros". | Pede confirmação; "Tarefa desativada."; a próxima execução mostra "Desativada". | |

## Tickets

| ID | Perfil | O que fazer | Resultado esperado | Resultado |
|---|---|---|---|---|
| UT-TIC-01 | Cliente UAT | Abrir um chamado escolhendo um item do catálogo. | Mesa e prioridade vêm do item; o chamado ganha um número `AP-AAAA-NNNN`; chega o e-mail "[Aponta] O Chamado … foi aberto com sucesso". | |
| UT-TIC-02 | Cliente UAT | Abrir um chamado marcando "Meu problema não está catalogado" e deixando título e descrição em branco. | "Título é obrigatório" e "Descrição é obrigatória". | |
| UT-TIC-03 | Atendente | Usar "Salvar e criar novo". | "Chamado criado." e o formulário volta limpo. | |
| UT-TIC-04 | Atendente | Preencher título e descrição, pressionar Esc e escolher "Continuar editando". Repetir e escolher "Descartar". | A tela pergunta "Descartar alterações?". Continuar preserva os dados. Descartar sai do formulário. | |
| UT-TIC-05 | Atendente | Abrir um chamado selecionando um "Ticket Pai". Reabrir o chamado criado. | O agrupamento mostra o protocolo do pai escolhido, sem aviso de vínculo pendente. | |
| UT-TIC-06 | Atendente | Abrir um chamado preenchendo Solicitante, Seguidores e Agendar Ticket. [Retorno #927](https://github.com/dmrepositorio/aponta/issues/927) | Conferir os dados ao reabrir com usuários elegíveis. Registrar o resultado na issue vinculada. | |
| UT-TIC-07 | Atendente | Anexar PDFs de 2, 11, 25 e 26 MB e um `.exe`. [Retorno #899](https://github.com/dmrepositorio/aponta/issues/899) | Os três primeiros entram. O de 26 MB recebe aviso de limite de 25 MB e o `.exe` recebe aviso de tipo não permitido. Ambos os avisos identificam o arquivo. | |
| UT-TIC-08 | Admin | Em Mesa, marcar anexo obrigatório numa mesa. Abrir um chamado nela sem anexo. | "Anexe ao menos um arquivo: esta mesa exige anexo." | |
| UT-TIC-09 | Admin | Deixar uma mesa inativa e tentar abrir um chamado nela. | "Esta mesa está inativa." | |
| UT-TIC-10 | Atendente | Na lista, ligar os atalhos Meus, Não atendidos, Vencidos e Pausados, um de cada vez. | Cada um filtra a lista e aparece como etiqueta removível; "Redefinir filtros" limpa tudo. | |
| UT-TIC-11 | Cliente UAT | Conferir a lista. | Abre em modo Lista, sem opção de Kanban, sem os atalhos Meus e Não atendidos. | |
| UT-TIC-12 | Atendente | Mudar o agrupamento, a ordenação e as colunas da lista. Entrar em outro navegador. | As escolhas continuam iguais no outro navegador. | |
| UT-TIC-13 | Atendente | No Kanban por estágio, arrastar um cartão para uma coluna sem transição permitida. [Retorno #928](https://github.com/dmrepositorio/aponta/issues/928) | Só as colunas permitidas ficam destacadas; ao soltar na errada aparece "Transição de estágio não permitida para este chamado." | |
| UT-TIC-14 | Atendente | No Kanban, expandir a coluna Resolvido e recarregar a página. | A coluna continua expandida. | |
| UT-TIC-15 | Atendente | Em Busca avançada, clicar em Buscar sem filtro e depois com a data final antes da inicial. | "Preencha ao menos um filtro" e "A data final não pode ser anterior à data inicial". | |
| UT-TIC-16 | Atendente | Buscar por uma palavra que só existe na descrição de um chamado. | O chamado aparece no resultado. | |
| UT-TIC-17 | Cliente Master UAT | Abrir a Busca avançada. | Não aparecem os campos Cliente e Atendente. | |

## Atendimento do ticket

| ID | Perfil | O que fazer | Resultado esperado | Resultado |
|---|---|---|---|---|
| UT-ATE-01 | Atendente | Atribuir o chamado do UT-TIC-01 a si mesmo. | "Chamado atribuído a …" e o e-mail "[Aponta] Novo chamado atribuído a você" chega. | |
| UT-ATE-02 | Atendente | No chamado Aberto, abrir a lista de status. | Só aparecem Em Andamento e Escalonado. | |
| UT-ATE-03 | Atendente | Passar para Em Andamento e depois para Aguardando Cliente. | O SLA fica "Pausado"; o solicitante recebe o e-mail de mudança de status. | |
| UT-ATE-04 | Atendente | Voltar para Em Andamento e mudar para Resolvido. | Pede "Confirmar mudança de status"; depois "Status alterado para Resolvido". | |
| UT-ATE-05 | Atendente | Comentar com o campo vazio e depois com texto, usando Ctrl+Enter. [Retorno #901](https://github.com/dmrepositorio/aponta/issues/901) | "Comentário é obrigatório"; depois o comentário aparece com a etiqueta "Equipe" e o solicitante recebe "[Aponta] Nova resposta no chamado …". | |
| UT-ATE-06 | Atendente | Publicar uma nota interna. [Retorno #902](https://github.com/dmrepositorio/aponta/issues/902) | O formulário fica amarelo; a nota aparece marcada "Nota interna"; nenhum e-mail sai. | |
| UT-ATE-07 | Cliente UAT | Abrir o próprio chamado. [Retorno #903](https://github.com/dmrepositorio/aponta/issues/903) | Vê só as abas "Informações gerais" e "Comunicação"; não vê a nota interna. | |
| UT-ATE-08 | Cliente UAT | Tentar comentar no próprio chamado. [Retorno #904](https://github.com/dmrepositorio/aponta/issues/904) | Hoje o cliente não consegue comentar (ver Decisões pendentes). Registre o que aparece. | |
| UT-ATE-09 | Cliente UAT | Responder por e-mail ao aviso do chamado, mantendo o número `AP-…` no assunto. [Retorno #929](https://github.com/dmrepositorio/aponta/issues/929) | A resposta vira comentário público no chamado. Precisa do IMAP ligado. | |
| UT-ATE-10 | Atendente | Criar o checklist "Pré-resolução", incluir duas tarefas e remover uma. | A lista guarda a tarefa que ficou. | |
| UT-ATE-11 | Atendente | Remover um anexo enviado por outra pessoa. | Recusado, a menos que o Atendente tenha a permissão de remover anexos. | |
| UT-ATE-12 | Gerente UAT | Excluir um chamado sem apontamentos aberto pela equipe. Depois tentar excluir o chamado do UT-TIC-01, aberto pelo cliente. | O primeiro é excluído após a confirmação; o segundo é recusado com "Não é possível excluir o ticket AP-…: foi aberto pelo cliente". | |
| UT-ATE-13 | Admin | Procurar o botão "Excluir ticket". | O Admin não vê o botão, porque a exclusão só vale por grupo explícito. | |
| UT-ATE-14 | Atendente | Reabrir um chamado Fechado. | Só reabre com a permissão de revisar e reabrir e se a mesa permitir; senão aparece "Esta mesa não permite reabrir tickets …". | |

## Avaliação do atendimento

Precisa de uma mesa com avaliação ligada.

| ID | Perfil | O que fazer | Resultado esperado | Resultado |
|---|---|---|---|---|
| UT-AVA-01 | Cliente UAT | Abrir o link do e-mail "[Aponta] Seu chamado … foi resolvido — avalie nosso atendimento", sem estar logado. | A página de avaliação abre com 1 a 5 estrelas e comentário opcional. | |
| UT-AVA-02 | Cliente UAT | Dar 4 estrelas, comentar e confirmar. Abrir o link de novo. | "Obrigado pela sua avaliação!"; na segunda vez, "Este chamado já foi avaliado anteriormente:". | |
| UT-AVA-03 | Qualquer | Abrir `/avaliar/` com um código inventado. | "Link inválido" | |
| UT-AVA-04 | Cliente UAT | No chamado resolvido, usar "Alterar Nota". | A nota nova substitui a anterior. | |
| UT-AVA-05 | Atendente | Tentar avaliar um chamado que não abriu. | "Só o autor do chamado pode avaliar" | |

## Agenda e apontamento

Os casos de apontamento usam o "Cliente UAT", com o contrato da preparação.

| ID | Perfil | O que fazer | Resultado esperado | Resultado |
|---|---|---|---|---|
| UT-AGE-01 | Atendente | Criar um compromisso sem título e com o fim antes do início. | "O título é obrigatório" e "A data/hora de término deve ser posterior ao início". | |
| UT-AGE-02 | Atendente | No fuso America/Sao_Paulo, criar um compromisso das 9h às 11h ligado ao UT-TIC-01 por "Buscar Chamado". Salvar e recarregar a semana. | O título vem do chamado, a organização deriva do solicitante e a agenda mantém o intervalo das 9h às 11h. | |
| UT-AGE-03 | Atendente | Registrar Férias para amanhã. Alternar as vistas mês, semana, dia e lista. | O compromisso aparece em todas as vistas. | |
| UT-AGE-04 | Atendente | Tentar alterar um compromisso criado pelo Gerente UAT. [Retorno #924](https://github.com/dmrepositorio/aponta/issues/924) | "Sem permissão para alterar este compromisso" | |
| UT-AGE-05 | Cliente UAT | Abrir a Agenda. [Retorno #895](https://github.com/dmrepositorio/aponta/issues/895) | Não há botão de criar compromisso. | |
| UT-APO-01 | Atendente | Como responsável pelo chamado, dentro da janela da agenda, informar a estimativa inicial se exigida. Selecionar "Iniciar apontamento" e depois "Parar". | Há um único cronômetro no cabeçalho. Ao parar, é possível abrir o lançamento com os horários registrados. | |
| UT-APO-02 | Atendente | Iniciar o cronômetro sem escolher contrato. [Retorno #915](https://github.com/dmrepositorio/aponta/issues/915) | "Selecione o contrato no lançamento antes de iniciar o cronômetro." | |
| UT-APO-03 | Atendente | Iniciar um segundo cronômetro na mesma agenda. [Retorno #923](https://github.com/dmrepositorio/aponta/issues/923) | "Já há um cronômetro aberto nesta agenda" | |
| UT-APO-04 | Atendente | Lançar um apontamento manual sem descrição, depois com o fim antes do início. | "Por favor, descreva as atividades executadas." e a mensagem de horário de término. | |
| UT-APO-05 | Atendente | Lançar um apontamento para o Gerente UAT. [Retorno #916](https://github.com/dmrepositorio/aponta/issues/916) | "Técnicos só podem registrar apontamento de horas para si mesmos" | |
| UT-APO-06 | Atendente | Usar "Salvar e fechar ticket". | O apontamento é salvo e o chamado vai para o estágio final. O botão fica desabilitado quando não há estágio final alcançável. | |
| UT-APO-07 | Atendente | Lançar um apontamento com "Próximo Estágio" preenchido. | O chamado avança para esse estágio. | |
| UT-APO-08 | Atendente | Lançar um apontamento num dia sem agenda. | "Apontamento enviado para liberação" e a linha marcada "Pendente de liberação". | |
| UT-APO-09 | Gerente UAT | Em Liberações, abrir o pendente e negar sem motivo, depois com motivo. | "Informe o motivo da negação."; depois o apontamento sai da lista e é estornado. | |
| UT-APO-10 | Gerente UAT | Liberar outro pendente. | "Liberação concedida" e o apontamento continua no chamado. | |
| UT-APO-11 | Gerente UAT | Lançar um apontamento fora da janela e tentar liberar o próprio. | "Ninguém decide o próprio apontamento" | |
| UT-APO-12 | Atendente | Abrir Liberações. | "Você não tem permissão para decidir liberações." | |
| UT-APO-13 | Gerente UAT | Conferir o sino depois do UT-APO-08 e o Atendente depois do UT-APO-10. | Gerente recebe o aviso de liberação pendente; Atendente recebe o aviso da decisão. O clique abre o lugar certo. | |
| UT-APO-14 | Atendente | Deixar o cronômetro correndo até passar a duração da agenda (use uma agenda curta, de 15 minutos). | O sistema fecha o cronômetro sozinho, o apontamento fica travado e chega o e-mail ao consultor. | |
| UT-APO-15 | Atendente | Remover um apontamento próprio e tentar remover o de outra pessoa. | O próprio sai após "Deseja realmente remover este apontamento de horas?"; o de outra pessoa é recusado sem a permissão de remover qualquer apontamento. | |

## Contratos

| ID | Perfil | O que fazer | Resultado esperado | Resultado |
|---|---|---|---|---|
| UT-CTR-01 | Admin | Salvar um contrato sem empresa e com o fim da vigência antes do início. | "Selecione a empresa." e "O fim da vigência deve ser igual ou posterior ao início." | |
| UT-CTR-02 | Admin | Marcar "Condições comerciais aprovadas" sem mesa vinculada. | "Para aprovar, escolha uma modalidade atual, início da vigência e ao menos uma mesa vinculada à empresa." | |
| UT-CTR-03 | Admin | No contrato aprovado da preparação, trocar a empresa. | "Contrato comercial aprovado preserva empresa e modalidade; crie outro contrato para essa mudança" | |
| UT-CTR-04 | Admin | Registrar um aditivo com "Novas condições a partir de" no mês que vem. | O aditivo é aceito e os apontamentos anteriores mantêm o valor antigo. | |
| UT-CTR-05 | Admin | Excluir um contrato que tem apontamentos. | "Contrato com apontamentos não pode ser excluído; desative-o para preservar o histórico" | |
| UT-CTR-06 | Atendente | Abrir Contratos. [Retorno #900](https://github.com/dmrepositorio/aponta/issues/900) | Vê os contratos sem os botões de criar, editar e excluir, e com os valores mascarados. | |
| UT-CTR-07 | Cliente Master UAT | Abrir Contratos. | Vê só os contratos do "Cliente UAT". | |

## Dashboard e relatórios

| ID | Perfil | O que fazer | Resultado esperado | Resultado |
|---|---|---|---|---|
| UT-DAS-01 | Atendente | Abrir o Dashboard e clicar em cada indicador do "Resumo de tickets". | Cada clique abre a lista já filtrada, e o total da lista bate com o número do cartão. | |
| UT-DAS-02 | Atendente | Na pizza "Tickets em andamento", trocar entre responsável, mesa, cliente e tipo de recurso. | O gráfico muda e os totais somam o mesmo número. | |
| UT-DAS-03 | Atendente | Na aba Horas, comparar "Minhas horas apontadas" com os apontamentos feitos hoje. | As horas de hoje batem. | |
| UT-REL-01 | Atendente | Abrir Relatórios > Carga de Trabalho. | Vê só a própria carga. | |
| UT-REL-02 | Admin | Abrir Carga de Trabalho e ordenar por Tempo Apontado. | Vê todos os atendentes; a ordenação funciona nos dois sentidos. | |
| UT-REL-03 | Gerente UAT | Em Faturamento Base, escolher o mês final antes do inicial. [Retorno #909](https://github.com/dmrepositorio/aponta/issues/909) | "O mês final não pode ser anterior ao início." e a consulta não roda. | |
| UT-REL-04 | Gerente UAT | Em Faturamento Base, consultar o Cliente UAT no mês atual e conferir o detalhamento. [Retorno #917](https://github.com/dmrepositorio/aponta/issues/917) | O total do cliente consolida mensalidades e apontamentos faturáveis dos contratos aplicáveis. Conferir as horas do UT-APO, incluindo o pendente liberado. | |
| UT-REL-05 | Cliente Master UAT | Abrir Relatórios. [Retorno #905](https://github.com/dmrepositorio/aponta/issues/905) | Vê só os dados do "Cliente UAT". | |
| UT-REL-06 | Admin | Em Resultado gerencial, tentar salvar um custo por técnico com três casas decimais. | O formulário impede a gravação e exibe "Informe técnico, vigência e custo válido com até duas casas decimais." | |

## Base de conhecimento

| ID | Perfil | O que fazer | Resultado esperado | Resultado |
|---|---|---|---|---|
| UT-BAS-01 | Atendente | Criar uma pasta e, nela, um artigo público com tag e anexo. [Retorno #921](https://github.com/dmrepositorio/aponta/issues/921) | O artigo aparece na pasta e na busca pela tag. | |
| UT-BAS-02 | Atendente | Criar um artigo privado compartilhado só com o "Cliente UAT". [Retorno #922](https://github.com/dmrepositorio/aponta/issues/922) | Leva a marca "Interno". | |
| UT-BAS-03 | Cliente UAT e Cliente Outro UAT | Procurar os dois artigos. | Cliente UAT vê os dois; Cliente Outro UAT vê só o público. | |
| UT-BAS-04 | Gerente UAT | Editar o artigo criado pelo Atendente. | "Só o autor do artigo ou um ADMIN podem editá-lo" | |
| UT-BAS-05 | Atendente | Anexar ao artigo um arquivo de mais de 25 MB. | Recusado. | |

## Cofre de senhas

| ID | Perfil | O que fazer | Resultado esperado | Resultado |
|---|---|---|---|---|
| UT-COF-01 | Admin | Criar uma pasta e uma senha usando "Gerar senha". | "Senha gerada. Use "Mostrar senha" para conferir antes de salvar." e a senha fica salva. | |
| UT-COF-02 | Atendente | Revelar a senha e esperar 30 segundos. Copiar usuário e senha. | A senha volta a ficar oculta depois de 30 segundos; aparecem "Usuário copiado" e "Senha copiada". | |
| UT-COF-03 | Atendente | Tentar criar ou editar uma senha. | Não consegue; só o Admin gerencia. | |
| UT-COF-04 | Admin | Excluir a pasta com a senha dentro. | "Não é possível remover uma pasta que contém credenciais" | |
| UT-COF-05 | Admin | Em Auditoria, filtrar o dia de hoje pelo Atendente. | Aparecem "Revelou a senha", "Copiou o usuário" e "Copiou a senha" do UT-COF-02. | |
| UT-COF-06 | Cliente Master UAT | Abrir `/vault` pelo endereço. | Acesso negado. | |

## Notificações e e-mails

Precisa de SMTP configurado. Sem SMTP o sistema não envia nada e só registra no log.

| ID | Perfil | O que fazer | Resultado esperado | Resultado |
|---|---|---|---|---|
| UT-NOT-01 | Cliente UAT | Conferir a caixa de entrada depois de UT-TIC-01, UT-ATE-03 e UT-ATE-05. [Retorno #919](https://github.com/dmrepositorio/aponta/issues/919) | Chegam os e-mails de abertura, de mudança de status e de nova resposta. O status deve aparecer em português; hoje vem o nome técnico, como `IN_PROGRESS` (ver Possíveis defeitos). | |
| UT-NOT-02 | Atendente | Conferir a caixa de entrada depois de UT-ATE-01. | Chega o e-mail de chamado atribuído. | |
| UT-NOT-03 | Cliente UAT | Responder por e-mail sem o número `AP-…` no assunto. | Nada acontece no sistema. | |
| UT-NOT-04 | Gerente UAT | Acumular mais de 9 notificações. | O sino mostra "9+". | |
| UT-NOT-05 | Gerente UAT | Clicar numa notificação. | Abre o chamado ou a tela de Liberações. | |
| UT-NOT-06 | Gerente UAT | Usar "Marcar todas como lidas". | O contador zera e a lista mostra as notificações como lidas. | |

## Documentação e integração por IA

| ID | Perfil | O que fazer | Resultado esperado | Resultado |
|---|---|---|---|---|
| UT-DOC-01 | Cliente UAT | Abrir Documentação e buscar "cofre", depois uma palavra que não existe. | Mostra a seção do cofre; depois "Nenhuma seção encontrada". | |
| UT-DOC-02 | Qualquer | Abrir `/docs#mcp` direto pelo endereço. | A página abre na seção MCP. | |
| UT-MCP-01 | Atendente | Configurar o MCP num assistente de IA com o token do UT-CON-09 e pedir a lista de chamados. | Lista os mesmos chamados que o Atendente vê na tela. | |
| UT-MCP-02 | Cliente UAT | Com o token de um cliente, pedir a lista do cofre. [Retorno #914](https://github.com/dmrepositorio/aponta/issues/914) | Recusado. | |

## Possíveis defeitos

Hipóteses da leitura inicial que ainda precisam de conferência. Consulte os retornos antes de repetir os testes.

| Caso | Hipótese original | Onde |
|---|---|---|
| UT-ACE-04 | A API responde 403 com "Usuário inativo. Contate o administrador do sistema.", mas a tela só trata 401 e 429 e mostra "Algo deu errado. Tente novamente." | `apps/web/src/pages/LoginPage.tsx:320` |
| UT-ACE-13 | A espera do login social sempre diz "Entrando com o Google…", também no GitHub. | `apps/web/src/pages/LoginPage.tsx:389` |
| UT-NOT-01 | O e-mail de mudança de status leva o nome técnico do status. | `apps/api/src/mail/listeners/ticket-events.listener.ts:77` |
| UT-PER-02 | O Gerente de Atendimento tem a permissão de mesas e abre `/service-desks`, mas o item Mesa não aparece no menu lateral dele. | `apps/web/src/components/layout/Sidebar.tsx` |
| UT-MES-03 | Excluir uma mesa não confere se ela tem tickets. | `apps/api/src/service-desks/` |

## Mudanças que afetam o reteste

- Na abertura, diferencie o filtro de empresa da atribuição comercial. Com a função habilitada e permissão, selecione uma empresa da mesa e confira o vínculo ao reabrir ([#1058](https://github.com/dmrepositorio/aponta/pull/1058)). Solicitante e seguidores continuam em validação na [#927](https://github.com/dmrepositorio/aponta/issues/927).
- No detalhe do chamado, valide conforme permissões e configuração as abas Histórico, Compromissos, Valorização, Assinatura eletrônica e GitHub. O aceite é opcional. Confira o prazo, o consumo e o saldo da estimativa após lançar horas ([#1068](https://github.com/dmrepositorio/aponta/pull/1068)).
- Em Resultado gerencial, Faturamento Base e Carga de Trabalho, compare a exportação em PDF e Excel com a consulta ([#974](https://github.com/dmrepositorio/aponta/pull/974), [#983](https://github.com/dmrepositorio/aponta/pull/983)).
- No menu do usuário, confira Claro, Escuro e Sistema. Repita o acesso à mesma conta em outro navegador e confirme a preferência ([#938](https://github.com/dmrepositorio/aponta/pull/938)).

## Limitações conhecidas

- E-mail recebido não abre chamado novo; só a resposta a um chamado existente vira comentário.
- Não há integração com WhatsApp. O valor WhatsApp aparece só na coluna Origem.
- Não há tela com a lista de sessões abertas do usuário.

## Decisões pendentes

- Cliente comentando no chamado. Com os grupos padrão, Cliente e Cliente Master não comentam: a chave de comunicação fica só nos grupos da equipe, e o teste automático confirma esse bloqueio. Se o cliente deve responder pela tela, o grupo padrão dele precisa da chave. Decida antes de rodar o UT-ATE-08.
- Quais flags desligadas por padrão entram no aceite (convite, segundo fator, login social, permissão só por chave). As que ficarem fora deixam os casos delas como Bloqueado.

## O que já tem teste automático

Os testes Playwright em `apps/web-e2e/src` rodam em todo PR e na fila de merge. Eles já cobrem o login do seed e o cadastro, a troca de senha e o perfil, a abertura e a atribuição de chamado, os filtros por mesa e status, a busca na descrição, a transição de estágio por apontamento, os contratos com excedente, os grupos de permissões e a matriz de acesso por perfil (quase toda pela API).

Entre as regressões automatizadas estão o vínculo com o pai (`ticket-parent.spec.ts`), a concorrência em mesas (`mesa-vinculos.spec.ts`), os compromissos do chamado (`ticket-appointments.spec.ts`), estimativas e liberações (`technical-estimate.spec.ts` e `technical-release.spec.ts`) e o tema da conta (`tema-usuario.spec.ts`). Consulte a [suíte atual](../../apps/web-e2e/src) para conferir a cobertura de cada fluxo.
