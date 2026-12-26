import {
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { FEATURE_FLAGS } from '../feature-flags/feature-flags';
import {
  DEFAULT_PERMISSION_GROUPS,
  GROUP_ONLY_KEYS,
} from '../permission-groups/default-permission-groups';
import {
  PermissionCategory,
  PERMISSION_CATALOG,
} from '../permission-groups/permission-catalog';
import { RepositoryCreationAccess } from './repository-creation-access';

const create = 'CREATE_GITHUB_REPOSITORIES';
const manage = 'MANAGE_JIRA_GITHUB_ISSUES';

function setup(permissionOnly = true) {
  const env: Record<string, string> = {
    FEATURE_GITHUB_CRIAR_REPOSITORIOS: 'true',
    FEATURE_GITHUB_DESTINOS: 'true',
    FEATURE_RBAC_PERMISSION_ONLY: String(permissionOnly),
  };
  const flags = new FeatureFlagsService(FEATURE_FLAGS, env);
  const effective = jest.fn().mockResolvedValue(new Set([create, manage]));
  const management = jest.fn().mockResolvedValue(true);
  const access = new RepositoryCreationAccess(
    flags,
    { getEffectivePermissions: effective } as never,
    { management } as never,
  );
  const check = (role: Role = 'AGENT') =>
    access.assertAllowed('ticket', { id: 'actor', role });
  return { check, effective, management, env, flags };
}

it('registra a permissão técnica somente para concessão explícita por grupo', () => {
  expect(PERMISSION_CATALOG.filter((entry) => entry.key === create)).toEqual([
    expect.objectContaining({ category: PermissionCategory.TECHNICAL }),
  ]);
  expect(GROUP_ONLY_KEYS).toContain(create);
  for (const group of Object.values(DEFAULT_PERMISSION_GROUPS))
    expect(group.permissions).not.toContain(create);
});
it('começa desligada, com responsável e data de remoção', () => {
  expect(FEATURE_FLAGS).toContainEqual(
    expect.objectContaining({
      key: 'github-criar-repositorios',
      owner: 'alfredo',
      defaultValue: false,
      removeBy: '2027-03-31',
    }),
  );
});
it.each(['FEATURE_GITHUB_CRIAR_REPOSITORIOS', 'FEATURE_GITHUB_DESTINOS'])(
  'bloqueia sem %s antes de consultar permissões ou chamado',
  async (key) => {
    const { check, env, effective, management } = setup();
    env[key] = 'false';
    await expect(check()).rejects.toThrow(ServiceUnavailableException);
    expect(effective).not.toHaveBeenCalled();
    expect(management).not.toHaveBeenCalled();
  },
);
describe.each([true, false])('rbac-permission-only=%s', (permissionOnly) => {
  it.each([Role.AGENT, Role.AGENT_MASTER, Role.ADMIN])(
    'autoriza %s com os dois direitos e revalida revogação',
    async (role) => {
      const { check, effective, management, flags } = setup(permissionOnly);
      expect(flags.isRbacPermissionOnly()).toBe(permissionOnly);
      await expect(check(role)).resolves.toBeUndefined();
      expect(effective).toHaveBeenCalledWith('actor');
      expect(management).toHaveBeenCalledWith('ticket', { id: 'actor', role });
      for (const grants of [[manage], [create], []]) {
        effective.mockResolvedValueOnce(new Set(grants));
        await expect(check(role)).rejects.toThrow(ForbiddenException);
      }
      expect(management).toHaveBeenCalledTimes(1);
    },
  );
  it.each([Role.CLIENT, Role.CLIENT_MASTER])(
    'recusa %s mesmo com permissões',
    async (role) => {
      const { check, management } = setup(permissionOnly);
      await expect(check(role)).rejects.toThrow(ForbiddenException);
      expect(management).not.toHaveBeenCalled();
    },
  );
  it('nega mesa sem gestão e preserva recurso fora do escopo como 404', async () => {
    const { check, management } = setup(permissionOnly);
    management
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new NotFoundException());
    await expect(check()).rejects.toThrow(ForbiddenException);
    await expect(check()).rejects.toThrow(NotFoundException);
  });
});
