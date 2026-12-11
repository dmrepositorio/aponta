---
status: accepted
---

# Autorização por permissão de grupo, não por perfil

O Aponta naseu com autorização por `role` (`ADMIN`, `AGENT_MASTER`, `AGENT`, `CLIENT_MASTER`, `CLIENT`): decorators `@Roles()` nos controllers e `TenantHelper` nos services checavam diretamente o campo `User.role`. Decidimos migrar para autorização por **permissão de grupo**: cada usuário pertence a um ou mais `PermissionGroup`, e a autorização de qualquer ação é decidida pela posse de uma chave de permissão do catálogo (`PermissionsGuard` / `@RequirePermission()`). O `role` passa a ser só um rótulo de agrupamento e um critério de recorte de dados, sem decisão de acesso. Decisão consolidada e registrada no tracker issue 523 ("tudo por regras"), resultado das rodadas de planejamento com o Alfredo.

## Considered Options

**Opção A — Manter checagem por `role` (rejeitada).** Simples de ler, já funcionava. Rejeitada porque: (1) acoplamento forte entre identidade e capacidade — ADMIN ganha e perde tudo junto, sem granularidade; (2) inviabiliza delegar ações específicas sem mudar o perfil; (3) o bypass automático de ADMIN passa a ser invisível no código e difícil de auditar.

**Opção B — ABAC completo com atributos do recurso (rejeitada).** Flexibilidade máxima. Rejeitada porque a complexidade de avaliação de políticas (atributo do sujeito × atributo do recurso × contexto) é desproporcional ao porte atual do Aponta e ao volume de regras necessário.

**Opção C — Permissão de grupo com `role` como rótulo (aceita).** Catálogo de ~86 chaves agrupadas em cinco categorias (Administrativa, Cliente, Gestão, Relatório, Técnica). Cada grupo de permissões é um conjunto nomeado de chaves; um usuário pode estar em múltiplos grupos, e a autorização é a união das permissões de todos eles. O `role` permanece no schema para: (a) determinar o grupo padrão criado ao cadastrar o usuário; (b) servir de critério de recorte de dados no `ScopeResolver`. O administrador pode criar grupos adicionais, renomear os padrões e revogar chaves sem mexer no perfil de ninguém.

## Consequences

**Positivas:**
- Delegação granular: é possível dar ao AGENT_MASTER a chave `DELETE_TICKETS` sem dar `MANAGE_SERVICE_DESKS`, e vice-versa.
- O bypass de ADMIN é removido (Fase 3 do tracker issue 523): ADMIN passa a precisar das permissões do seu grupo como qualquer outro usuário, tornando a superfície de auditoria uniforme.
- Novas ações entram no catálogo sem migration de coluna — `PermissionGroup.permissions` é uma lista de strings.

**Negativas / mitigações:**
- Migração em fases: os grupos padrão (`DEFAULT_PERMISSION_GROUPS` em `permission-groups/default-permission-groups.ts`, com `defaultKey` estável) garantem que nenhum usuário existente perde acesso no dia do deploy. O `TenantHelper` legado coexiste com o `ScopeResolver` durante a transição, atrás da flag `rbac-permission-only` (env `FEATURE_RBAC_PERMISSION_ONLY`), removida ao término da migração.
- Risco de over-grant na geração dos grupos padrão: documentado chave a chave em `default-permission-groups.ts` (DMTE-126, DMTE-128) e aceito onde a granularidade do catálogo não permite divisão sem retrabalho desproporcional.
- Specs escritas antes desta decisão (DMTE-479, DMTE-503, DMTE-550) têm partes que assumem autorização por `role`; essas specs estão anotadas como parcialmente superadas pelo tracker issue 523.

## Peças-chave do modelo

| Peça | Localização | Responsabilidade |
|------|------------|-----------------|
| Catálogo de permissões | `permission-groups/permission-catalog.ts` | Lista canônica de todas as chaves válidas |
| Grupos padrão | `permission-groups/default-permission-groups.ts` | Um grupo por `role`, criado ao cadastrar usuário |
| Guard | `permissions/permissions.guard.ts` | Verifica posse da chave exigida pelo endpoint |
| Escopo de dados | `core/security/scope-resolver.ts` | `WHERE` Prisma derivado de permissões, não de `role` |
| Flag de migração | `feature-flags/feature-flags.ts` (`rbac-permission-only`) | Liga/desliga a troca de `TenantHelper` → `ScopeResolver` |
