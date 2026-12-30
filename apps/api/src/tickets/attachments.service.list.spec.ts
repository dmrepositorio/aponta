import { Role } from '@prisma/client';
import { AttachmentsService } from './attachments.service';
import { AttachmentAccess } from './attachment-access';

/** Issue 732: anexo só de apontamento não aparece na lista do chamado para quem não vê apontamentos. */
const build = (flagOn: boolean, permitted: string[] = []) => {
  const findMany = jest.fn(async () => []);
  const access = new AttachmentAccess(
    { isRbacPermissionOnly: () => flagOn } as any,
    {
      hasPermission: async (_id: string, key: string) =>
        permitted.includes(key),
    } as any,
  );
  const service = new AttachmentsService(
    { ticketAttachment: { findMany } } as any,
    access,
  );
  return { service, findMany };
};
const user = (role: Role) =>
  ({ id: 'u', email: 'x@y.z', role, organizationId: null }) as any;
const hidden = { OR: [{ worklogId: null }, { commentId: { not: null } }] };

describe('AttachmentsService.findAllByTicket e anexos de apontamento', () => {
  it.each([Role.ADMIN, Role.AGENT_MASTER, Role.AGENT])(
    '%s vê todos os anexos do chamado (flag desligada)',
    async (role) => {
      const { service, findMany } = build(false);
      await service.findAllByTicket('t1', user(role));
      expect(findMany.mock.calls[0][0].where).toEqual({ ticketId: 't1' });
    },
  );

  it.each([Role.CLIENT_MASTER, Role.CLIENT])(
    '%s não recebe anexo só de apontamento (flag desligada)',
    async (role) => {
      const { service, findMany } = build(false);
      await service.findAllByTicket('t1', user(role));
      expect(findMany.mock.calls[0][0].where).toEqual({
        ticketId: 't1',
        ...hidden,
      });
    },
  );

  it('com a flag ligada decide a permissão CREATE_EDIT_WORKLOGS', async () => {
    const withKey = build(true, ['CREATE_EDIT_WORKLOGS']);
    await withKey.service.findAllByTicket('t1', user(Role.CLIENT));
    expect(withKey.findMany.mock.calls[0][0].where).toEqual({ ticketId: 't1' });

    const without = build(true);
    await without.service.findAllByTicket('t1', user(Role.ADMIN));
    expect(without.findMany.mock.calls[0][0].where).toEqual({
      ticketId: 't1',
      ...hidden,
    });
  });
});
