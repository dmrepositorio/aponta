import { MaskAccess } from '../comments/mask-access';
import { DEFAULT_PERMISSION_GROUPS } from '../permission-groups/default-permission-groups';
import { Role } from '@prisma/client';
import { AttachmentsService } from './attachments.service';
import { AttachmentAccess } from './attachment-access';

/** Issue 732: anexo só de apontamento não aparece na lista do chamado para quem não vê apontamentos. */
const build = (flagOn: boolean, permitted: string[] = []) => {
  const findMany = jest.fn(async (_args: unknown) => []);
  const flags = { isRbacPermissionOnly: () => flagOn } as any;
  const permissions = {
    getEffectivePermissions: async () => new Set(permitted),
    hasPermission: async (_id: string, key: string) => permitted.includes(key),
  } as any;
  const access = new AttachmentAccess(flags, permissions);
  const service = new AttachmentsService(
    { ticketAttachment: { findMany } } as any,
    access,
    new MaskAccess(flags, permissions),
  );
  return { service, findMany };
};
const user = (role: Role) =>
  ({ id: 'u', email: 'x@y.z', role, organizationId: null }) as any;
const whereOf = (findMany: jest.Mock) =>
  (findMany.mock.calls[0][0] as { where: unknown }).where;
const publicOnly = {
  AND: [{ OR: [{ commentId: null }, { comment: { isInternal: false } }] }],
};
const hidden = { OR: [{ worklogId: null }, { commentId: { not: null } }] };

describe('AttachmentsService.findAllByTicket e anexos de apontamento', () => {
  it.each([Role.ADMIN, Role.AGENT_MASTER, Role.AGENT])(
    '%s vê todos os anexos do chamado (flag desligada)',
    async (role) => {
      const { service, findMany } = build(
        false,
        DEFAULT_PERMISSION_GROUPS[role].permissions,
      );
      await service.findAllByTicket('t1', user(role));
      expect(whereOf(findMany)).toEqual({ ticketId: 't1' });
    },
  );

  it.each([Role.CLIENT_MASTER, Role.CLIENT])(
    '%s não recebe anexo só de apontamento (flag desligada)',
    async (role) => {
      const { service, findMany } = build(
        false,
        DEFAULT_PERMISSION_GROUPS[role].permissions,
      );
      await service.findAllByTicket('t1', user(role));
      expect(whereOf(findMany)).toEqual({
        ticketId: 't1',
        ...hidden,
        ...publicOnly,
      });
    },
  );

  it.each([true, false])(
    'separa anexos da equipe e protege os dados do autor de resposta pública (flag %s)',
    async (flagOn) => {
      const staff = build(flagOn, [
        'CREATE_EDIT_WORKLOGS',
        'VIEW_ADD_INTERNAL_COMMUNICATION',
        'VIEW_TEAM_MEMBER_NAMES',
      ]);
      await staff.service.findAllByTicket('t1', user(Role.AGENT));
      expect(whereOf(staff.findMany)).toEqual({ ticketId: 't1' });
      const client = build(flagOn, [
        'ACCESS_CLIENT_PORTAL',
        'VIEW_OWN_TICKETS',
      ]);
      const uploader = {
        id: 'agent',
        name: 'Atendente',
        email: 'agent@example.invalid',
      };
      const uploaded = { id: 'upload', commentId: null, uploader };
      const reply = { id: 'reply', commentId: 'c1', uploader };
      client.findMany.mockResolvedValueOnce([uploaded, reply] as never);
      const files = await client.service.findAllByTicket(
        't1',
        user(Role.CLIENT),
      );
      expect(files).toEqual([
        uploaded,
        { ...reply, uploader: { id: 'agent' } },
      ]);
    },
  );

  it('com a flag ligada decide a permissão CREATE_EDIT_WORKLOGS', async () => {
    const withKey = build(true, ['CREATE_EDIT_WORKLOGS']);
    await withKey.service.findAllByTicket('t1', user(Role.CLIENT));
    expect(whereOf(withKey.findMany)).toEqual({
      ticketId: 't1',
      ...publicOnly,
    });

    const without = build(true);
    await without.service.findAllByTicket('t1', user(Role.ADMIN));
    expect(whereOf(without.findMany)).toEqual({
      ticketId: 't1',
      ...hidden,
      ...publicOnly,
    });
  });
});
