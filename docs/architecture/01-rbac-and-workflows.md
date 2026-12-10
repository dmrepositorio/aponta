# Autorização e Ciclo de Vida do Chamado (Aponta HD)

Este documento descreve o modelo de autorização (RBAC por permissão de grupo) e a máquina de estados do chamado. Toda nova funcionalidade deve respeitar estas premissas.

## 1. Modelo de autorização

### 1.1 Princípio central

A autorização é decidida pelas **permissões do grupo**, não pelo perfil (`role`) do usuário. O `role` é um rótulo de agrupamento e um critério de recorte de dados; ele nunca determina sozinho o que o usuário pode fazer.

Cada usuário pertence a um ou mais `PermissionGroup`. A autorização de uma ação é dada pela união das permissões de todos os grupos do usuário. O catálogo completo de chaves de permissão está em `permission-groups/permission-catalog.ts`; as categorias são: Administrativa, Cliente, Gestão, Relatório e Técnica.

Decisão do dono registrada: o bypass automático de `ADMIN` no `PermissionsGuard` é removido na Fase 3 do tracker issue 523 — a partir dali, ADMIN só faz o que o seu grupo de permissões autoriza, como qualquer outro usuário.

### 1.2 Perfis (role) como rótulo

Os cinco perfis existem no schema (`Role` enum do Prisma) e cumprem dois papéis restritos:

- **Recorte de dados**: o `ScopeResolver` (`core/security/scope-resolver.ts`) usa as permissões do grupo para determinar o filtro `WHERE` Prisma que cada usuário enxerga (tickets, mesas, contratos, apontamentos, credenciais).
- **Agrupamento visual e padrão**: cada perfil tem um grupo de permissões padrão com `defaultKey` estável (ver `permission-groups/default-permission-groups.ts`), criado automaticamente para todo usuário novo. O administrador pode renomear o grupo ou criar outros; a ligação do usuário usa o `defaultKey`, nunca o nome.

| Perfil | defaultKey | Nível |
|--------|-----------|-------|
| ADMIN | `default-admin` | Interno |
| AGENT_MASTER | `default-agent-master` | Interno |
| AGENT | `default-agent` | Interno |
| CLIENT_MASTER | `default-client-master` | Externo |
| CLIENT | `default-client` | Externo |

`CLIENT_MASTER` é o usuário externo com visão da organização. Sem comentário interno nem nome de equipe no código — decisão do dono (tracker issue 523).

### 1.3 Escopo de dados por permissão (ScopeResolver)

`ScopeResolver` (`core/security/scope-resolver.ts`) é a única fonte de filtros de escopo de dados. Ele recebe o usuário e o conjunto de permissões e devolve um `WHERE` Prisma. Os candidatos são testados do mais amplo ao mais estreito; o primeiro que o usuário possui e é aplicável vence. Se nenhum candidato se aplica, o resultado é `fail-closed` (UUID impossível).

| Recurso | Chaves de escopo (mais ampla → mais estreita) |
|---------|----------------------------------------------|
| Tickets | `VIEW_ALL_TICKETS` → `VIEW_ALL_CLIENT_TICKETS` → `VIEW_DESK_TICKETS` → `VIEW_OWN_TICKETS` |
| Mesas | `VIEW_ALL_SERVICE_DESKS` → `VIEW_ASSIGNED_SERVICE_DESKS` → `VIEW_ORGANIZATION_SERVICE_DESKS` |
| Contratos | `VIEW_ALL_CONTRACTS` → `VIEW_ORGANIZATION_CONTRACTS` → `VIEW_ASSIGNED_DESK_CONTRACTS` |
| Apontamentos | `VIEW_ALL_APPOINTMENTS` → `VIEW_ORGANIZATION_APPOINTMENTS` → `VIEW_OWN_APPOINTMENTS` |
| Credenciais | `VIEW_ALL_CREDENTIALS` |

O `TenantHelper` legado (`core/security/tenant.helper.ts`) faz a mesma filtragem por `role`; ele coexiste com o `ScopeResolver` durante a migração, atrás da flag `rbac-permission-only` (ver 1.4).

### 1.4 Flag de migração

A flag `rbac-permission-only` (arquivo `feature-flags/feature-flags.ts`, env `FEATURE_RBAC_PERMISSION_ONLY`) controla a troca gradual:

- **Desligada (padrão):** os callers usam `TenantHelper` (filtro por `role`) — comportamento de hoje.
- **Ligada:** os callers usam `ScopeResolver` (filtro por permissão).

Os testes dos módulos migrados rodam nos dois modos (parametrizados). A flag é removida quando todas as fases estiverem concluídas (data-limite: 2027-03-31).

---

## 2. Máquina de estados do chamado

Status no schema: `OPEN`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`.

**Expansão projetada (versão 1.5):** `PENDING_CUSTOMER`, `ON_HOLD`, `PENDING_APPROVAL`, `ESCALATED`.

**Status adicional (DMTE-490):** `PENDING_SANKHYA` ("Aguardando Sankhya"): chamado parado à espera de um chamado aberto na Sankhya. Entra a partir de `IN_PROGRESS`, volta para `IN_PROGRESS` ou vai a `RESOLVED`, pausa o SLA como `ON_HOLD` e conta em "Pausados".

**Transições válidas no GET (issue 494):** `GET /tickets/:id` devolve `allowedStatuses` (aditivo; ausente para CLIENT), a lista de status que `PATCH /tickets/:id/status` aceita para quem lê, considerando permissão, política da mesa e a máquina de estados. A lista e o PATCH usam a mesma função (`apps/api/src/tickets/ticket-status-transitions.ts`); a API é a única que valida e a tela só reflete.

### Fluxos de referência

**C1 — Caminho feliz:** CLIENT cria (OPEN, SLA inicia) → AGENT assume (IN_PROGRESS) → AGENT resolve (RESOLVED, SLA pausa, CSAT notificado) → CLIENT confirma (CLOSED, imutável).

**C2 — Escalonamento:** AGENT identifica complexidade N3 → ESCALATED → AGENT_MASTER atua, recalcula SLA se necessário.

**C3 — Pêndulo do cliente:** AGENT aguarda evidência → PENDING_CUSTOMER (SLA congela) → CLIENT anexa resposta via portal ou IMAP reply → IN_PROGRESS (SLA retoma).

**C4 — Quebra de demanda:** AGENT isola a demanda → ON_HOLD → 3 sub-tickets autônomos despachados para filas distintas → fechamento do pai só quando 100% dos filhos fecharem.

**C5 — Hierarquia de aprovação:** demanda exige autorização comercial → PENDING_APPROVAL → CLIENT_MASTER da organização libera ou derruba → CLIENT assiste, sem poder de decisão.

---

_Documento atualizado em 2026-12-10 pelo Lote 5c do tracker issue 523 (tudo por regras). A versão anterior descrevia autorização por perfil, modelo substituído por autorização por permissão de grupo._
