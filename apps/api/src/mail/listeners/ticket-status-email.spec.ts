import { TicketStatus } from '@prisma/client';
import { TicketEventsListener } from './ticket-events.listener';

// Issue #919: o cliente recebia o código do enum (IN_PROGRESS) no assunto e no texto.
describe('e-mail de mudança de status', () => {
  const sendEmail = jest.fn();
  const listener = new TicketEventsListener(
    { sendEmail } as never,
    { get: () => undefined } as never,
  );

  beforeEach(() => sendEmail.mockReset());

  it.each([
    [TicketStatus.OPEN, 'Aberto'],
    [TicketStatus.IN_PROGRESS, 'Em Andamento'],
    [TicketStatus.PENDING_CUSTOMER, 'Aguardando Cliente'],
    [TicketStatus.ON_HOLD, 'Aguardando Terceiros'],
    [TicketStatus.PENDING_SANKHYA, 'Aguardando Sankhya'],
    [TicketStatus.PENDING_APPROVAL, 'Aguardando Aprovação'],
    [TicketStatus.ESCALATED, 'Escalonado'],
    [TicketStatus.CLOSED, 'Fechado'],
  ])('%s aparece como "%s" no assunto e no texto', async (status, label) => {
    await listener.handleTicketStatusChangedEvent({
      ticket: { id: 't1', protocol: 'AP-2026-0007', title: 'Teste', status },
      requesterEmail: 'cliente@example.com',
    });

    const { subject, text } = sendEmail.mock.calls[0][0];
    expect(subject).toBe(
      `[Aponta] Status do chamado AP-2026-0007 mudou para ${label}`,
    );
    expect(text).toContain(`mudou para ${label}.`);
    expect(`${subject}${text}`).not.toContain(status);
  });
});
