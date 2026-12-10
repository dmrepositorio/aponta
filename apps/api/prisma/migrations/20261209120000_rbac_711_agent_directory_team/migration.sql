-- #711 (decisao do dono na #498): a equipe inteira ve todos os atendentes no seletor de
-- atribuicao. Da VIEW_AGENT_DIRECTORY (lista de agentes sem escopo de mesa) aos grupos padrao
-- Gerente de Atendimento e Atendente; a migracao 1h ja a deu ao Administrador. Clientes nao recebem.
-- Com a flag rbac-permission-only desligada o perfil decide (UserAccess.canViewAgentDirectory), e
-- os grupos padrao tem de dar o mesmo resultado quando ela for ligada.
-- Aditiva e idempotente: os grupos sao localizados por defaultKey (nunca por nome), so acrescenta
-- o que falta e a guarda NOT (@>) impede qualquer escrita numa segunda execucao. Sem remocao nem
-- insercao de linhas; grupos personalizados nao sao tocados.
-- Pre-requisito: a migracao 3a0 (grupos padrao criados) ja rodou.

UPDATE "PermissionGroup"
SET "permissions" = "permissions" || ARRAY(
      SELECT k FROM unnest(ARRAY['VIEW_AGENT_DIRECTORY']::text[]) AS k WHERE k <> ALL("permissions")
    ),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "defaultKey" = 'default-agent-master'
  AND NOT ("permissions" @> ARRAY['VIEW_AGENT_DIRECTORY']::text[]);

UPDATE "PermissionGroup"
SET "permissions" = "permissions" || ARRAY(
      SELECT k FROM unnest(ARRAY['VIEW_AGENT_DIRECTORY']::text[]) AS k WHERE k <> ALL("permissions")
    ),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "defaultKey" = 'default-agent'
  AND NOT ("permissions" @> ARRAY['VIEW_AGENT_DIRECTORY']::text[]);
