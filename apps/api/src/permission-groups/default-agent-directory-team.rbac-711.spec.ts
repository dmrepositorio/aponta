import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Role } from '@prisma/client';
import {
  DEFAULT_GROUP_KEY,
  DEFAULT_PERMISSION_GROUPS,
} from './default-permission-groups';

/**
 * #711 (decisão do dono na #498): a equipe inteira vê todos os atendentes no seletor de
 * atribuição. Com a flag `rbac-permission-only` ligada isso vem de VIEW_AGENT_DIRECTORY, que até
 * aqui só o Administrador tinha (migração 1h, #577). Esta migração dá a chave aos grupos padrão
 * Gerente de Atendimento e Atendente, no mesmo formato da 1h: aditiva, idempotente, por
 * defaultKey e nunca por nome. Clientes não recebem a chave.
 */

const KEY = 'VIEW_AGENT_DIRECTORY';
const TEAM_ROLES = [Role.AGENT_MASTER, Role.AGENT] as const;
const previousMigration = '20261128170000_rbac_3a0_reconcile_default_groups';
const migrationsDir = resolve(__dirname, '../../prisma/migrations');
const sorted = (list: readonly string[]) => [...list].sort();

function findMigration(): { name: string; sql: string } | undefined {
  if (!existsSync(migrationsDir)) return undefined;
  return readdirSync(migrationsDir)
    .filter((name) => /^\d{14}_rbac_711_/.test(name))
    .map((name) => ({ name, file: join(migrationsDir, name, 'migration.sql') }))
    .filter(({ file }) => existsSync(file))
    .map(({ name, file }) => ({
      name,
      sql: readFileSync(file, 'utf8').replace(/\r\n/g, '\n'),
    }))[0];
}

const statements = (sql: string) =>
  sql.split(/;\s*\n/).filter((s) => /\bUPDATE\b/i.test(s));
const keysIn = (list: string) =>
  [...list.matchAll(/'([A-Z_]+)'/g)].map((m) => m[1] as string);
const defaultKeyOf = (stmt: string) =>
  /WHERE "defaultKey" = '([a-z-]+)'/.exec(stmt)?.[1];
const unnestOf = (stmt: string) =>
  /unnest\(ARRAY\[([^\]]*)\]/.exec(stmt)?.[1] ?? '';
const guardOf = (stmt: string) =>
  /NOT \("permissions" @> ARRAY\[([^\]]*)\]/.exec(stmt)?.[1] ?? '';

/** Todas as regras da migração, em um só lugar: devolve as violações (vazio = correta). */
function violations(sql: string): string[] {
  const out: string[] = [];
  const updates = statements(sql);
  const expectedGroups = sorted(TEAM_ROLES.map((r) => DEFAULT_GROUP_KEY[r]));
  const groups = sorted(
    updates.map((s) => defaultKeyOf(s) ?? '(sem defaultKey)'),
  );
  if (JSON.stringify(groups) !== JSON.stringify(expectedGroups))
    out.push(`grupos dos UPDATE: ${groups.join(', ')}`);
  for (const stmt of updates) {
    const group = defaultKeyOf(stmt);
    if (JSON.stringify(keysIn(unnestOf(stmt))) !== JSON.stringify([KEY]))
      out.push(`${group}: unnest diferente de ${KEY}`);
    if (JSON.stringify(keysIn(guardOf(stmt))) !== JSON.stringify([KEY]))
      out.push(`${group}: guarda diferente de ${KEY}`);
    if (!/SET "permissions" = "permissions" \|\| ARRAY\(/.test(stmt))
      out.push(`${group}: SET sem "permissions" ||`);
    if (!/WHERE k <> ALL\("permissions"\)/.test(stmt))
      out.push(`${group}: sem WHERE k <> ALL`);
    if (!/AND NOT \("permissions" @> ARRAY\[/.test(stmt))
      out.push(`${group}: sem guarda NOT (@>)`);
    if (!/"updatedAt" = CURRENT_TIMESTAMP/.test(stmt))
      out.push(`${group}: sem updatedAt`);
    if (/"name"\s*=/.test(stmt)) out.push(`${group}: localizado por nome`);
  }
  if (
    /array_remove|\bDELETE\b|\bDROP\b|\bTRUNCATE\b|\bINSERT\b|\bALTER\b/i.test(
      sql,
    )
  )
    out.push('remove, apaga, insere ou altera');
  return out;
}

describe('#711: grupos padrão do código', () => {
  it.each(Object.values(Role))(
    '%s tem VIEW_AGENT_DIRECTORY só se for da equipe',
    (role) => {
      const has = DEFAULT_PERMISSION_GROUPS[role].permissions.includes(KEY);
      expect({ role, has }).toEqual({
        role,
        has:
          role === Role.ADMIN ||
          role === Role.AGENT_MASTER ||
          role === Role.AGENT,
      });
    },
  );
});

describe('#711: migração aditiva e idempotente', () => {
  const sql = () => findMigration()?.sql ?? '';

  it('existe uma migração rbac_711', () => {
    expect(findMigration()).toBeDefined();
  });

  it('é posterior à migração 3a0', () => {
    expect(findMigration()?.name.localeCompare(previousMigration)).toBe(1);
  });

  it('o SQL real não tem violação', () => {
    expect(findMigration()).toBeDefined();
    expect(violations(sql())).toEqual([]);
  });

  it('a chave da migração está no grupo padrão do código (migração = seed)', () => {
    expect(findMigration()).toBeDefined();
    for (const role of TEAM_ROLES) {
      expect(DEFAULT_PERMISSION_GROUPS[role].permissions).toContain(KEY);
    }
  });
});

describe('#711: o validador pega mutações da migração', () => {
  const real = () => findMigration()?.sql ?? '';

  it.each([
    ['guarda sem o NOT', (s: string) => s.replace(/AND NOT \(/g, 'AND (')],
    [
      'UPDATE do Atendente vira do Cliente',
      (s: string) =>
        s.replace(
          /"defaultKey" = 'default-agent'\n/,
          `"defaultKey" = 'default-client'\n`,
        ),
    ],
    [
      'chave extra no unnest',
      (s: string) =>
        s.replace(
          /unnest\(ARRAY\['VIEW_AGENT_DIRECTORY'\]/,
          `unnest(ARRAY['VIEW_AGENT_DIRECTORY', 'MANAGE_USERS']`,
        ),
    ],
    [
      'sem updatedAt',
      (s: string) => s.replace(/,\s*"updatedAt" = CURRENT_TIMESTAMP/, ''),
    ],
    [
      'localizado por nome',
      (s: string) =>
        s.replace(
          /"defaultKey" = 'default-agent-master'/,
          `"name" = 'Gerente de Atendimento'`,
        ),
    ],
    ['com DELETE', (s: string) => `${s}\nDELETE FROM "PermissionGroupUser";\n`],
  ])('mutação: %s', (_label, mutate) => {
    expect(findMigration()).toBeDefined();
    const mutated = mutate(real());
    expect(mutated).not.toBe(real());
    expect(violations(mutated).length).toBeGreaterThan(0);
  });
});
