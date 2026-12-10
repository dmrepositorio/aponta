import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Role } from '@prisma/client';
import {
  DEFAULT_GROUP_KEY,
  DEFAULT_PERMISSION_GROUPS,
  GROUP_ONLY_KEYS,
  ROLE_GROUP_NAME,
} from './default-permission-groups';
import { PERMISSION_KEYS } from './permission-catalog';

/**
 * Lote 3a0 do tracker #523 (#594): reconcilia os grupos padrão em produção.
 * A produção só tem o grupo Administrador (36 chaves); faltam Gerente de Atendimento, Atendente,
 * Cliente Master e Cliente, e nenhum usuário está em grupo algum. As migrações anteriores só fazem
 * UPDATE por defaultKey, então não surtiram efeito nos grupos ausentes.
 * A migração é aditiva e idempotente:
 *  1. cria por defaultKey os grupos padrão que faltam (INSERT ... ON CONFLICT ("defaultKey") DO NOTHING);
 *  2. une às chaves de cada um dos 5 grupos padrão as de DEFAULT_PERMISSION_GROUPS que faltarem
 *     (Administrador: catálogo inteiro menos GROUP_ONLY_KEYS, o mesmo que o seed grava);
 *  3. vincula ao grupo default-admin todo usuário ADMIN ativo (efeito neutro hoje, pelo bypass);
 *  4. NÃO vincula AGENT nem CLIENT (concederia acesso que eles não têm hoje).
 * Comportamento efetivo inalterado com a flag rbac-permission-only desligada.
 */

const ROLES_TO_CREATE = [
  Role.AGENT_MASTER,
  Role.AGENT,
  Role.CLIENT_MASTER,
  Role.CLIENT,
] as const;
const ALL_ROLES = Object.values(Role);
/**
 * Exceção única e explícita (AC-13, DMTE-551, regra de segurança do dono): nenhuma migração pode conceder
 * esta chave a grupo existente (two-factor.admin.http.spec.ts barra qualquer migração que a cite).
 * O seed e DEFAULT_PERMISSION_GROUPS continuam com ela; o dono a concede por grupo na tela.
 */
const NOT_GRANTED_BY_MIGRATION = ['DISABLE_USER_TWO_FACTOR'];
/**
 * Chaves que os grupos padrão do código ganharam depois da 3a0, por migração própria. A 3a0 é
 * imutável: o que ela concede é DEFAULT_PERMISSION_GROUPS menos estas chaves.
 * #711 (decisão do dono na #498): a equipe inteira vê todos os atendentes.
 */
const GRANTED_AFTER_3A0: Record<Role, string[]> = {
  [Role.ADMIN]: [],
  [Role.AGENT_MASTER]: ['VIEW_AGENT_DIRECTORY'],
  [Role.AGENT]: ['VIEW_AGENT_DIRECTORY'],
  [Role.CLIENT_MASTER]: [],
  [Role.CLIENT]: [],
};
const migrationKeys = (role: Role) =>
  DEFAULT_PERMISSION_GROUPS[role].permissions.filter(
    (k) =>
      !NOT_GRANTED_BY_MIGRATION.includes(k) &&
      !GRANTED_AFTER_3A0[role].includes(k),
  );

const sorted = (list: readonly string[]) => [...list].sort();
const migrationsDir = resolve(__dirname, '../../prisma/migrations');
const previousMigration = '20261128160000_rbac_1i_decision_keys';

function findMigration(): { name: string; sql: string } | undefined {
  if (!existsSync(migrationsDir)) return undefined;
  return readdirSync(migrationsDir)
    .filter((name) => /^\d{14}_rbac_3a0_/.test(name))
    .map((name) => ({ name, file: join(migrationsDir, name, 'migration.sql') }))
    .filter(({ file }) => existsSync(file))
    .map(({ name, file }) => ({
      name,
      sql: readFileSync(file, 'utf8').replace(/\r\n/g, '\n'),
    }))[0];
}

const allStatements = (sql: string) =>
  sql
    .split(/;\s*\n/)
    .filter((s) =>
      /^\s*(INSERT|UPDATE)\b/im.test(s.replace(/^(\s*--.*\n)+/g, '')),
    );
const body = (stmt: string) => stmt.replace(/^(\s*--.*\n)+/g, '');
const groupInserts = (sql: string) =>
  allStatements(sql).filter((s) =>
    /^\s*INSERT INTO "PermissionGroup"\s*\(/i.test(body(s)),
  );
const groupUpdates = (sql: string) =>
  allStatements(sql).filter((s) =>
    /^\s*UPDATE "PermissionGroup"\s/i.test(body(s)),
  );
const memberInserts = (sql: string) =>
  allStatements(sql).filter((s) =>
    /^\s*INSERT INTO "PermissionGroupUser"\s/i.test(body(s)),
  );

const keysIn = (list: string) =>
  [...list.matchAll(/'([A-Z0-9_]+)'/g)].map((m) => m[1] as string);
const defaultKeyOf = (stmt: string) =>
  /WHERE "defaultKey" = '([a-z-]+)'/.exec(stmt)?.[1];
const unnestOf = (stmt: string) =>
  /unnest\(ARRAY\[([^\]]*)\]/.exec(stmt)?.[1] ?? '';
const guardOf = (stmt: string) =>
  /NOT \("permissions" @> ARRAY\[([^\]]*)\]/.exec(stmt)?.[1] ?? '';
const updateFor = (sql: string, role: Role) =>
  groupUpdates(sql).filter((s) => defaultKeyOf(s) === DEFAULT_GROUP_KEY[role]);
const insertFor = (sql: string, role: Role) =>
  groupInserts(sql).filter((s) => s.includes(`'${DEFAULT_GROUP_KEY[role]}'`));

/** Valores literais do INSERT do grupo: id, nome, defaultKey, descrição. */
const insertFields = (stmt: string) => {
  const m =
    /VALUES\s*\(\s*gen_random_uuid\(\)::text,\s*'((?:[^']|'')*)',\s*'([a-z-]+)',\s*'((?:[^']|'')*)',\s*ARRAY\[\]::text\[\],\s*CURRENT_TIMESTAMP,\s*CURRENT_TIMESTAMP\s*\)/.exec(
      stmt,
    );
  return m
    ? {
        name: m[1]?.replace(/''/g, "'"),
        defaultKey: m[2],
        description: m[3]?.replace(/''/g, "'"),
      }
    : undefined;
};

/** Todas as regras da migração, em um só lugar: devolve as violações (vazio = correta). */
function violations(sql: string): string[] {
  const out: string[] = [];
  const inserts = groupInserts(sql);
  const updates = groupUpdates(sql);
  const members = memberInserts(sql);

  if (inserts.length !== ROLES_TO_CREATE.length)
    out.push(`quantidade de INSERT de grupo: ${inserts.length}`);
  for (const role of ALL_ROLES) {
    const found = insertFor(sql, role);
    if (!(ROLES_TO_CREATE as readonly Role[]).includes(role)) {
      if (found.length !== 0)
        out.push(
          `${role} não deveria ter INSERT de grupo (o Administrador já existe)`,
        );
      continue;
    }
    if (found.length !== 1) {
      out.push(`${role}: INSERT de grupo = ${found.length}`);
      continue;
    }
    const stmt = found[0] as string;
    const f = insertFields(stmt);
    if (!f) out.push(`${role}: INSERT fora do formato esperado`);
    else {
      if (f.name !== ROLE_GROUP_NAME[role])
        out.push(`${role}: nome diferente do seed`);
      if (f.defaultKey !== DEFAULT_GROUP_KEY[role])
        out.push(`${role}: defaultKey diferente`);
      if (f.description !== DEFAULT_PERMISSION_GROUPS[role].description)
        out.push(`${role}: descrição diferente do seed`);
    }
    if (!/ON CONFLICT \("defaultKey"\) DO NOTHING/.test(stmt))
      out.push(`${role}: INSERT sem ON CONFLICT ("defaultKey") DO NOTHING`);
    if (
      !/^\s*INSERT INTO "PermissionGroup" \("id", "name", "defaultKey", "description", "permissions", "createdAt", "updatedAt"\)/.test(
        body(stmt),
      )
    )
      out.push(`${role}: colunas do INSERT`);
  }

  if (updates.length !== ALL_ROLES.length)
    out.push(`quantidade de UPDATE: ${updates.length}`);
  for (const role of ALL_ROLES) {
    const found = updateFor(sql, role);
    if (found.length !== 1) {
      out.push(`${role}: UPDATE por defaultKey = ${found.length}`);
      continue;
    }
    const stmt = found[0] as string;
    const expected = migrationKeys(role);
    const unnestKeys = keysIn(unnestOf(stmt));
    if (JSON.stringify(sorted(unnestKeys)) !== JSON.stringify(sorted(expected)))
      out.push(`${role}: unnest diferente de DEFAULT_PERMISSION_GROUPS`);
    if (new Set(unnestKeys).size !== unnestKeys.length)
      out.push(`${role}: unnest com chave repetida`);
    if (
      JSON.stringify(sorted(keysIn(guardOf(stmt)))) !==
        JSON.stringify(sorted(unnestKeys)) ||
      unnestKeys.length === 0
    )
      out.push(`${role}: guarda diferente do unnest`);
    if (!/SET "permissions" = "permissions" \|\| ARRAY\(/.test(stmt))
      out.push(`${role}: SET sem "permissions" ||`);
    if (!/WHERE k <> ALL\("permissions"\)/.test(stmt))
      out.push(`${role}: sem WHERE k <> ALL`);
    if (!/AND NOT \("permissions" @> ARRAY\[/.test(stmt))
      out.push(`${role}: sem guarda NOT (@>)`);
    if (!/"updatedAt" = CURRENT_TIMESTAMP/.test(stmt))
      out.push(`${role}: sem updatedAt`);
    if (/"name"\s*=/.test(stmt)) out.push(`${role}: localizado por nome`);
  }

  // Ordem: todo INSERT de grupo antes do primeiro UPDATE, e o vínculo por último.
  const pos = (s: string) => sql.indexOf(s);
  const lastInsert = Math.max(-1, ...inserts.map(pos));
  const firstUpdate = Math.min(Number.MAX_SAFE_INTEGER, ...updates.map(pos));
  if (inserts.length > 0 && updates.length > 0 && lastInsert > firstUpdate)
    out.push('INSERT de grupo depois de UPDATE');
  const lastUpdate = Math.max(-1, ...updates.map(pos));
  if (members.length > 0 && Math.min(...members.map(pos)) < lastUpdate)
    out.push('vínculo antes dos UPDATE');

  if (members.length !== 1)
    out.push(`quantidade de INSERT de vínculo: ${members.length}`);
  for (const stmt of members) {
    const b = body(stmt);
    if (
      !/INSERT INTO "PermissionGroupUser" \("permissionGroupId", "userId"\)/.test(
        b,
      )
    )
      out.push('vínculo: colunas');
    if (!/g\."defaultKey" = 'default-admin'/.test(b))
      out.push('vínculo: não é por defaultKey default-admin');
    if (!/u\."role" = 'ADMIN'/.test(b))
      out.push('vínculo: não filtra role ADMIN');
    if (!/u\."active" = true/.test(b))
      out.push('vínculo: não filtra usuário ativo');
    if (!/ON CONFLICT DO NOTHING/.test(b))
      out.push('vínculo: sem ON CONFLICT DO NOTHING');
    if (/'(AGENT|AGENT_MASTER|CLIENT|CLIENT_MASTER)'/.test(b))
      out.push('vínculo: concede grupo a AGENT/CLIENT');
  }

  if (/array_remove|\bDELETE\b|\bDROP\b|\bTRUNCATE\b|\bALTER\b/i.test(sql))
    out.push('comando destrutivo');
  if (/\bINSERT INTO\b(?!\s+"PermissionGroup(User)?"\s*\()/i.test(sql))
    out.push('INSERT em tabela inesperada');
  return out;
}

/** Aplica `fn` à instrução escolhida e devolve o SQL mutado. */
const mutate = (sql: string, target: string, fn: (stmt: string) => string) =>
  sql.replace(target, fn(target));
const dropLastKey = (list: string) =>
  list.replace(/,\s*'[A-Z0-9_]+'(?=\])/, '');

describe('Lote 3a0: grupos padrão no código (#594)', () => {
  it('o Administrador tem o catálogo inteiro menos GROUP_ONLY_KEYS (o que o seed grava)', () => {
    const expected = PERMISSION_KEYS.filter(
      (k) => !GROUP_ONLY_KEYS.includes(k),
    );
    expect(sorted(DEFAULT_PERMISSION_GROUPS[Role.ADMIN].permissions)).toEqual(
      sorted(expected),
    );
  });

  it('cada grupo padrão tem nome, chave e descrição não vazios e únicos', () => {
    expect(new Set(ALL_ROLES.map((r) => ROLE_GROUP_NAME[r])).size).toBe(
      ALL_ROLES.length,
    );
    expect(new Set(ALL_ROLES.map((r) => DEFAULT_GROUP_KEY[r])).size).toBe(
      ALL_ROLES.length,
    );
    for (const r of ALL_ROLES)
      expect(
        DEFAULT_PERMISSION_GROUPS[r].description.trim().length,
      ).toBeGreaterThan(3);
  });

  it('nenhum grupo padrão repete chave nem lista chave fora do catálogo', () => {
    for (const role of ALL_ROLES) {
      const list = DEFAULT_PERMISSION_GROUPS[role].permissions;
      expect(new Set(list).size).toBe(list.length);
      for (const key of list) expect(PERMISSION_KEYS).toContain(key);
    }
  });
});

describe('Lote 3a0: exceção da chave de segundo fator (AC-13)', () => {
  it('a exceção é exatamente uma chave, só do Administrador, e a migração nunca a cita', () => {
    expect(NOT_GRANTED_BY_MIGRATION).toEqual(['DISABLE_USER_TWO_FACTOR']);
    for (const role of ALL_ROLES) {
      const diff = DEFAULT_PERMISSION_GROUPS[role].permissions.filter(
        (k) =>
          !migrationKeys(role).includes(k) &&
          !GRANTED_AFTER_3A0[role].includes(k),
      );
      expect(diff).toEqual(role === Role.ADMIN ? NOT_GRANTED_BY_MIGRATION : []);
    }
    expect(sorted(migrationKeys(Role.ADMIN))).toEqual(
      sorted(
        PERMISSION_KEYS.filter(
          (k) =>
            !GROUP_ONLY_KEYS.includes(k) &&
            !NOT_GRANTED_BY_MIGRATION.includes(k),
        ),
      ),
    );
    expect(findMigration()).toBeDefined();
    expect(findMigration()?.sql).not.toContain('DISABLE_USER_TWO_FACTOR');
  });
});

describe('Lote 3a0: migração aditiva e idempotente (#594)', () => {
  const sql = () => findMigration()?.sql ?? '';

  it('existe uma migração rbac_3a0', () => {
    expect(findMigration()?.name).toMatch(/^\d{14}_rbac_3a0_/);
  });

  it('é posterior à migração do 1i', () => {
    expect(findMigration()).toBeDefined();
    expect((findMigration()?.name ?? '') > previousMigration).toBe(true);
  });

  it('cria só os 4 grupos que faltam, por defaultKey, com nome e descrição do seed', () => {
    expect(sql()).not.toBe('');
    const inserts = groupInserts(sql());
    expect(inserts).toHaveLength(ROLES_TO_CREATE.length);
    for (const role of ROLES_TO_CREATE) {
      const found = insertFor(sql(), role);
      expect(found).toHaveLength(1);
      expect(insertFields(found[0] as string)).toEqual({
        name: ROLE_GROUP_NAME[role],
        defaultKey: DEFAULT_GROUP_KEY[role],
        description: DEFAULT_PERMISSION_GROUPS[role].description,
      });
      expect(found[0]).toMatch(/ON CONFLICT \("defaultKey"\) DO NOTHING/);
    }
    expect(insertFor(sql(), Role.ADMIN)).toHaveLength(0);
  });

  it.each(ALL_ROLES)(
    'o UPDATE do grupo de %s une exatamente as chaves de DEFAULT_PERMISSION_GROUPS',
    (role) => {
      const found = updateFor(sql(), role);
      expect(found).toHaveLength(1);
      expect(sorted(keysIn(unnestOf(found[0] as string)))).toEqual(
        sorted(migrationKeys(role)),
      );
    },
  );

  it('cada UPDATE acrescenta ao array existente, só o que falta, e atualiza o updatedAt', () => {
    const updates = groupUpdates(sql());
    expect(updates).toHaveLength(ALL_ROLES.length);
    for (const stmt of updates) {
      expect(stmt).toMatch(/SET "permissions" = "permissions" \|\| ARRAY\(/);
      expect(stmt).toMatch(/WHERE k <> ALL\("permissions"\)/);
      expect(stmt).toMatch(/"updatedAt" = CURRENT_TIMESTAMP/);
      expect(stmt).not.toMatch(/"name"\s*=/);
    }
  });

  it('a lista da guarda NOT (@>) é igual, como conjunto, à lista do unnest em cada UPDATE', () => {
    const updates = groupUpdates(sql());
    expect(updates).toHaveLength(ALL_ROLES.length);
    for (const stmt of updates) {
      expect(keysIn(unnestOf(stmt)).length).toBeGreaterThan(0);
      expect(sorted(keysIn(guardOf(stmt)))).toEqual(
        sorted(keysIn(unnestOf(stmt))),
      );
    }
  });

  it('os INSERT de grupo vêm antes dos UPDATE e o vínculo vem por último', () => {
    expect(sql()).not.toBe('');
    expect(
      violations(sql()).filter((v) =>
        /depois de UPDATE|antes dos UPDATE/.test(v),
      ),
    ).toEqual([]);
    expect(groupInserts(sql())).toHaveLength(ROLES_TO_CREATE.length);
  });

  it('vincula ao default-admin só usuário ADMIN ativo, por defaultKey, e nunca AGENT nem CLIENT', () => {
    const members = memberInserts(sql());
    expect(members).toHaveLength(1);
    const b = body(members[0] as string);
    expect(b).toMatch(/g\."defaultKey" = 'default-admin'/);
    expect(b).toMatch(/u\."role" = 'ADMIN'/);
    expect(b).toMatch(/u\."active" = true/);
    expect(b).toMatch(/ON CONFLICT DO NOTHING/);
    expect(b).not.toMatch(/'(AGENT|AGENT_MASTER|CLIENT|CLIENT_MASTER)'/);
  });

  it('nunca remove nem apaga (sem DELETE, DROP, TRUNCATE, ALTER, array_remove)', () => {
    expect(sql()).not.toBe('');
    expect(sql()).not.toMatch(
      /array_remove|\bDELETE\b|\bDROP\b|\bTRUNCATE\b|\bALTER\b/i,
    );
  });

  it('só toca PermissionGroup e PermissionGroupUser', () => {
    expect(sql()).not.toBe('');
    const tables = [
      ...sql().matchAll(/\b(?:INSERT INTO|UPDATE)\s+"(\w+)"/g),
    ].map((m) => m[1]);
    expect(tables.length).toBeGreaterThan(0);
    for (const t of tables)
      expect(['PermissionGroup', 'PermissionGroupUser']).toContain(t);
  });
});

describe('Lote 3a0: o validador pega mutações da migração (#594)', () => {
  const real = () => findMigration()?.sql ?? '';

  it('o SQL real não tem violação', () => {
    expect(real()).not.toBe('');
    expect(violations(real())).toEqual([]);
  });

  it.each(ALL_ROLES)('mutação: UPDATE de %s sem "permissions" ||', (role) => {
    const mutated = mutate(real(), updateFor(real(), role)[0] ?? '', (s) =>
      s.replace('"permissions" || ARRAY(', 'ARRAY('),
    );
    expect(mutated).not.toBe(real());
    expect(violations(mutated).length).toBeGreaterThan(0);
  });

  it.each(ALL_ROLES)(
    'mutação: lista do unnest encurtada no UPDATE de %s',
    (role) => {
      const mutated = mutate(real(), updateFor(real(), role)[0] ?? '', (s) =>
        s.replace(
          /(unnest\()(ARRAY\[[^\]]*\])/,
          (_m, a: string, b: string) => `${a}${dropLastKey(b)}`,
        ),
      );
      expect(mutated).not.toBe(real());
      expect(violations(mutated).length).toBeGreaterThan(0);
    },
  );

  it.each(ALL_ROLES)('mutação: guarda encurtada no UPDATE de %s', (role) => {
    const mutated = mutate(real(), updateFor(real(), role)[0] ?? '', (s) =>
      s.replace(
        /(NOT \("permissions" @> )(ARRAY\[[^\]]*\])/,
        (_m, a: string, b: string) => `${a}${dropLastKey(b)}`,
      ),
    );
    expect(mutated).not.toBe(real());
    expect(violations(mutated).length).toBeGreaterThan(0);
  });

  it.each(ALL_ROLES)(
    'mutação: guarda e unnest encurtados juntos no UPDATE de %s',
    (role) => {
      const mutated = mutate(real(), updateFor(real(), role)[0] ?? '', (s) =>
        s.replace(
          /(unnest\(|@> )(ARRAY\[[^\]]*\])/g,
          (_m, a: string, b: string) => `${a}${dropLastKey(b)}`,
        ),
      );
      expect(mutated).not.toBe(real());
      expect(violations(mutated).length).toBeGreaterThan(0);
    },
  );

  it.each(ALL_ROLES)('mutação: UPDATE de %s sem o updatedAt', (role) => {
    const mutated = mutate(real(), updateFor(real(), role)[0] ?? '', (s) =>
      s.replace(/,\s*"updatedAt" = CURRENT_TIMESTAMP/, ''),
    );
    expect(mutated).not.toBe(real());
    expect(violations(mutated).length).toBeGreaterThan(0);
  });

  it('mutação: guarda sem o NOT no UPDATE do Administrador', () => {
    const mutated = mutate(
      real(),
      updateFor(real(), Role.ADMIN)[0] ?? '',
      (s) => s.replace('NOT ("permissions" @>', '("permissions" @>'),
    );
    expect(mutated).not.toBe(real());
    expect(violations(mutated).length).toBeGreaterThan(0);
  });

  it('mutação: UPDATE do Administrador localizado por nome', () => {
    const mutated = mutate(
      real(),
      updateFor(real(), Role.ADMIN)[0] ?? '',
      (s) =>
        s.replace(`"defaultKey" = 'default-admin'`, `"name" = 'Administrador'`),
    );
    expect(mutated).not.toBe(real());
    expect(violations(mutated).length).toBeGreaterThan(0);
  });

  it('mutação: UPDATE do Atendente aponta para o defaultKey do Gerente', () => {
    const mutated = mutate(
      real(),
      updateFor(real(), Role.AGENT)[0] ?? '',
      (s) => s.replace(`'default-agent'`, `'default-agent-master'`),
    );
    expect(mutated).not.toBe(real());
    expect(violations(mutated).length).toBeGreaterThan(0);
  });

  it('mutação: chave que o Cliente não tem entra no UPDATE do Cliente (unnest e guarda)', () => {
    const mutated = mutate(
      real(),
      updateFor(real(), Role.CLIENT)[0] ?? '',
      (s) => s.replace(/ARRAY\['/g, `ARRAY['MANAGE_USERS', '`),
    );
    expect(mutated).not.toBe(real());
    expect(violations(mutated).length).toBeGreaterThan(0);
  });

  it.each(ROLES_TO_CREATE)(
    'mutação: INSERT do grupo de %s removido',
    (role) => {
      const target = insertFor(real(), role)[0] ?? '';
      const mutated = real().replace(`${target};`, '');
      expect(mutated).not.toBe(real());
      expect(violations(mutated).length).toBeGreaterThan(0);
    },
  );

  it.each(ROLES_TO_CREATE)(
    'mutação: INSERT do grupo de %s sem ON CONFLICT',
    (role) => {
      const mutated = mutate(real(), insertFor(real(), role)[0] ?? '', (s) =>
        s.replace(/\s*ON CONFLICT \("defaultKey"\) DO NOTHING/, ''),
      );
      expect(mutated).not.toBe(real());
      expect(violations(mutated).length).toBeGreaterThan(0);
    },
  );

  it.each(ROLES_TO_CREATE)(
    'mutação: INSERT do grupo de %s com nome diferente do seed',
    (role) => {
      const mutated = mutate(real(), insertFor(real(), role)[0] ?? '', (s) =>
        s.replace(`'${ROLE_GROUP_NAME[role]}'`, `'${ROLE_GROUP_NAME[role]} 2'`),
      );
      expect(mutated).not.toBe(real());
      expect(violations(mutated).length).toBeGreaterThan(0);
    },
  );

  it('mutação: INSERT do Cliente com descrição alterada', () => {
    const mutated = mutate(
      real(),
      insertFor(real(), Role.CLIENT)[0] ?? '',
      (s) => s.replace('Cliente isolado', 'Cliente'),
    );
    expect(mutated).not.toBe(real());
    expect(violations(mutated).length).toBeGreaterThan(0);
  });

  it('mutação: INSERT do Administrador (o grupo já existe)', () => {
    const extra = `INSERT INTO "PermissionGroup" ("id", "name", "defaultKey", "description", "permissions", "createdAt", "updatedAt")\nVALUES (gen_random_uuid()::text, '${ROLE_GROUP_NAME[Role.ADMIN]}', 'default-admin', 'x', ARRAY[]::text[], CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)\nON CONFLICT ("defaultKey") DO NOTHING;`;
    const mutated = `${extra}\n\n${real()}`;
    expect(violations(mutated).length).toBeGreaterThan(0);
  });

  it('mutação: vínculo sem ON CONFLICT', () => {
    const mutated = mutate(real(), memberInserts(real())[0] ?? '', (s) =>
      s.replace(/\s*ON CONFLICT DO NOTHING/, ''),
    );
    expect(mutated).not.toBe(real());
    expect(violations(mutated).length).toBeGreaterThan(0);
  });

  it('mutação: vínculo sem filtro de usuário ativo', () => {
    const mutated = mutate(real(), memberInserts(real())[0] ?? '', (s) =>
      s.replace(/\s*AND u\."active" = true/, ''),
    );
    expect(mutated).not.toBe(real());
    expect(violations(mutated).length).toBeGreaterThan(0);
  });

  it.each(['AGENT', 'CLIENT'])(
    'mutação: vínculo concede o grupo a %s',
    (role) => {
      const mutated = mutate(real(), memberInserts(real())[0] ?? '', (s) =>
        s.replace(`u."role" = 'ADMIN'`, `u."role" IN ('ADMIN', '${role}')`),
      );
      expect(mutated).not.toBe(real());
      expect(violations(mutated).length).toBeGreaterThan(0);
    },
  );

  it('mutação: vínculo ao grupo errado (default-agent)', () => {
    const mutated = mutate(real(), memberInserts(real())[0] ?? '', (s) =>
      s.replace(`'default-admin'`, `'default-agent'`),
    );
    expect(mutated).not.toBe(real());
    expect(violations(mutated).length).toBeGreaterThan(0);
  });

  it.each([
    'DELETE FROM "PermissionGroup" WHERE false;',
    'DROP TABLE "Foo";',
    'TRUNCATE "PermissionGroupUser";',
    `UPDATE "PermissionGroup" SET "permissions" = array_remove("permissions", 'X');`,
    `INSERT INTO "User" ("id") VALUES ('x');`,
  ])('mutação: comando proibido acrescentado (%s)', (extra) => {
    const mutated = `${real().trimEnd()}\n\n${extra}\n`;
    expect(violations(mutated).length).toBeGreaterThan(0);
  });
});
