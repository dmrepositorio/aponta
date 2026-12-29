import { updateTicket } from '../tickets/ticket-field-updates';
import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { FEATURE_FLAGS, resolveFlags } from '../feature-flags/feature-flags';
import { fakeTicketOperationContext } from '../testing/fake-ticket-operation-context';
import { addTicketSlaHours } from '../tickets/ticket-sla';
import { createWorklog } from './worklog-creation';
import { createPreAppointment } from './worklog-pre-appointments';
import type { WorklogOperationContext } from './worklog-operation-context';

const actor = { id: 'tech', role: Role.AGENT };
const flags = {
  isEnabled: (key: string) => key === 'technical-estimates',
  isRbacPermissionOnly: () => false,
};

describe('estimativa obrigatória #1063', () => {
  it('a chave inicia desligada e aceita ativação explícita', () => {
    expect(resolveFlags(FEATURE_FLAGS, {})['technical-estimates']).toBe(false);
    expect(
      resolveFlags(FEATURE_FLAGS, { FEATURE_TECHNICAL_ESTIMATES: 'true' })[
        'technical-estimates'
      ],
    ).toBe(true);
  });

  it.each(['manual', 'cronômetro'])(
    'bloqueia %s sem estimativa na API',
    async (path) => {
      const db = {
        ticket: { findUnique: jest.fn().mockResolvedValue({ id: 'ticket' }) },
        technicalEstimate: { findUnique: jest.fn().mockResolvedValue(null) },
        $queryRaw: jest.fn(),
        $transaction: jest.fn().mockResolvedValue({ id: 'registro' }),
      };
      const ctx = {
        prisma: db,
        flags,
        permissions: {
          canViewTicketValues: async () => false,
          canEditWorklogStartTime: async () => false,
        },
      } as unknown as WorklogOperationContext;
      const command =
        path === 'manual'
          ? createWorklog(
              ctx,
              'ticket',
              {
                startTime: '2026-12-11T11:00:00Z',
                endTime: '2026-12-11T12:00:00Z',
                description: 'Configuração',
                contractId: 'contract',
              },
              actor,
            )
          : createPreAppointment(
              ctx,
              'ticket',
              {
                beginning: '2026-12-11T11:00:00Z',
                initTime: '08:00',
                contractId: 'contract',
              },
              actor,
            );
      await expect(command).rejects.toThrow(/estimativa técnica/i);
    },
  );

  it('impede contornar a revisão usando a prorrogação comum', async () => {
    const { ctx, findOne } = fakeTicketOperationContext({
      serviceDesk: {
        findUnique: jest.fn().mockResolvedValue({
          allowAddSlaHours: true,
          slaControlEnabled: true,
        }),
      },
      technicalEstimate: {
        findUnique: jest.fn().mockResolvedValue({ minutes: 120 }),
      },
      ticket: { update: jest.fn().mockResolvedValue({ id: 't' }) },
    });
    Object.assign(ctx.prisma, { $queryRaw: jest.fn() });
    Object.assign(ctx, { flags });
    findOne.mockResolvedValue({ id: 't', serviceDeskId: 'mesa' });
    await expect(addTicketSlaHours(ctx, 't', 2, actor)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});

describe('Alteração de prioridade após estimativa #1059', () => {
  it.each([true, false])(
    'protege o prazo apenas com marco técnico iniciado (%s)',
    async (started) => {
      const update = jest.fn().mockResolvedValue({ id: 't' });
      const { ctx, findOne } = fakeTicketOperationContext({
        ticket: { update },
        serviceDesk: { findUnique: jest.fn().mockResolvedValue(null) },
        technicalEstimate: {
          findUnique: jest
            .fn()
            .mockResolvedValue({ startedAt: started ? new Date() : null }),
        },
      });
      Object.assign(ctx.prisma, { $queryRaw: jest.fn() });
      Object.assign(ctx, { flags });
      findOne.mockResolvedValue({
        id: 't',
        serviceDeskId: 'mesa',
        priority: 'MEDIUM',
        createdAt: new Date('2026-12-18T14:00:00Z'),
      });
      await updateTicket(ctx, 't', { priority: 'LOW' }, actor);
      const changes = update.mock.calls[0][0].data;
      expect(changes.priority).toBe('LOW');
      expect(changes.responseDeadline).toBeInstanceOf(Date);
      if (started) expect(changes).not.toHaveProperty('resolveDeadline');
      else expect(changes.resolveDeadline).toBeInstanceOf(Date);
    },
  );
});
