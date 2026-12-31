import { expect, test } from '@playwright/test';
import { technicalTicket } from './support/technical-ticket';

test('prazo público e sugestão de atribuição respeitam o perfil na consulta da fila', async ({
  request,
}) => {
  const f = await technicalTicket();
  try {
    const deadline = new Date(Date.now() + 3600000);
    await f.db.ticket.update({
      where: { id: f.ticket.id },
      data: { agentId: null, resolveDeadline: deadline },
    });
    for (const actor of [f.deskManager, f.agent, ...f.clients]) {
      const response = await request.get('/api/tickets', {
        headers: actor.headers,
        params: { search: f.ticket.protocol, includeIndicators: 'true' },
      });
      expect(response.status()).toBe(200);
      const { data } = await response.json();
      expect(data).toHaveLength(1);
      expect(data[0].id).toBe(f.ticket.id);
      const { indicators } = data[0];
      expect(indicators.effectiveResolveDeadline).toBe(deadline.toISOString());
      if (actor === f.deskManager)
        expect(indicators.internal.nextStep).toBe('Atribuir responsável');
      else if (actor === f.agent)
        expect(indicators.internal).not.toHaveProperty('nextStep');
      else
        expect(Object.keys(indicators)).toEqual(['effectiveResolveDeadline']);
    }
  } finally {
    await f.dispose();
  }
});
