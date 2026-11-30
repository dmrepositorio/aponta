import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { DEFAULT_PERMISSION_GROUPS } from '../permission-groups/default-permission-groups';
import { WorklogsService } from './worklogs.service';

/**
 * Lote 2j (#592), tracker #523: auditoria dos apontamentos de um chamado (AUDIT_WORKLOGS) nos dois modos da
 * flag `rbac-permission-only`. Hoje so o ADMIN, e so com a permissao de ver valores; essa segunda condicao
 * nao muda: continua exigida nos dois modos.
 */
const roles = [
  Role.ADMIN,
  Role.AGENT_MASTER,
  Role.AGENT,
  Role.CLIENT_MASTER,
  Role.CLIENT,
] as const;
const modes = [
  ['flag desligada', false],
  ['flag ligada', true],
] as const;
const actor = (role: Role) => ({ id: `u-${role}`, role });
const defaultGrants = () =>
  Object.fromEntries(
    roles.map((r) => [`u-${r}`, DEFAULT_PERMISSION_GROUPS[r].permissions]),
  );
const logs = [{ id: 'w1' }];

const setup = (
  flagOn: boolean,
  grants: Record<string, string[]> = defaultGrants(),
  canValues = true,
) => {
  const prisma: any = {
    ticket: { findUnique: jest.fn().mockResolvedValue({ id: 'ticket' }) },
    worklog: { findMany: jest.fn().mockResolvedValue(logs) },
  };
  const hasPermission = jest.fn(async (id: string, ...keys: string[]) =>
    (grants[id] ?? []).some((k) => keys.includes(k)),
  );
  const canViewTicketValues = jest.fn(async () => canValues);
  const flags = {
    isEnabled: jest.fn().mockReturnValue(false),
    isRbacPermissionOnly: () => flagOn,
  };
  const service = new WorklogsService(
    prisma,
    {} as any,
    {} as any,
    { hasPermission, canViewTicketValues } as any,
    flags as any,
    {} as any,
  );
  return { prisma, service, hasPermission, canViewTicketValues };
};

describe.each(modes)(
  'auditByTicket com grupos padrao: %s',
  (_label, flagOn) => {
    it.each(roles)('%s: so o ADMIN audita', async (role) => {
      const { service, prisma } = setup(flagOn);
      const attempt = service.auditByTicket('ticket', actor(role));
      if (role === Role.ADMIN) await expect(attempt).resolves.toEqual(logs);
      else {
        await expect(attempt).rejects.toThrow(ForbiddenException);
        expect(prisma.worklog.findMany).not.toHaveBeenCalled();
      }
    });

    it('ADMIN sem a permissao de ver valores e barrado', async () => {
      const { service, prisma } = setup(flagOn, defaultGrants(), false);
      await expect(
        service.auditByTicket('ticket', actor(Role.ADMIN)),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.worklog.findMany).not.toHaveBeenCalled();
    });
  },
);

describe('flag ligada: AUDIT_WORKLOGS decide, junto com ver valores', () => {
  it('AGENT com AUDIT_WORKLOGS e ver valores audita', async () => {
    const { service, hasPermission } = setup(true, {
      'u-AGENT': ['AUDIT_WORKLOGS'],
    });
    await expect(
      service.auditByTicket('ticket', actor(Role.AGENT)),
    ).resolves.toEqual(logs);
    expect(hasPermission).toHaveBeenCalledWith('u-AGENT', 'AUDIT_WORKLOGS');
  });

  it('AGENT com AUDIT_WORKLOGS mas sem ver valores e barrado', async () => {
    const { service } = setup(true, { 'u-AGENT': ['AUDIT_WORKLOGS'] }, false);
    await expect(
      service.auditByTicket('ticket', actor(Role.AGENT)),
    ).rejects.toThrow(ForbiddenException);
  });

  it('ADMIN sem AUDIT_WORKLOGS e barrado (sem bypass do perfil)', async () => {
    const { service, prisma } = setup(true, {
      'u-ADMIN': ['VIEW_TICKET_VALUES'],
    });
    await expect(
      service.auditByTicket('ticket', actor(Role.ADMIN)),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.worklog.findMany).not.toHaveBeenCalled();
  });

  it('a negacao de ver valores vale mesmo com AUDIT_WORKLOGS e a chave negada vale mesmo com ver valores', async () => {
    const { service } = setup(true, { 'u-AGENT': [] }, true);
    await expect(
      service.auditByTicket('ticket', actor(Role.AGENT)),
    ).rejects.toThrow(ForbiddenException);
  });
});

describe('flag desligada: so o perfil decide e AUDIT_WORKLOGS nem e consultada', () => {
  it('AGENT com a chave continua barrado', async () => {
    const { service, hasPermission } = setup(false, {
      'u-AGENT': ['AUDIT_WORKLOGS'],
    });
    await expect(
      service.auditByTicket('ticket', actor(Role.AGENT)),
    ).rejects.toThrow(ForbiddenException);
    expect(hasPermission).not.toHaveBeenCalledWith('u-AGENT', 'AUDIT_WORKLOGS');
  });

  it('ADMIN audita mesmo sem a chave', async () => {
    const { service } = setup(false, { 'u-ADMIN': [] });
    await expect(
      service.auditByTicket('ticket', actor(Role.ADMIN)),
    ).resolves.toEqual(logs);
  });
});
