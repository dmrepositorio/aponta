import { test, expect } from '@playwright/test';
import { technicalTicket } from './support/technical-ticket';

if (process.env['FEATURE_TECHNICAL_ESTIMATES'] === 'true') {
  test('prazo parte do início informado e revisão preserva o marco', async ({
    request,
  }) => {
    const f = await technicalTicket();
    try {
      const url = '/api/tickets/' + f.ticket.id;
      const estimate = url + '/technical-estimate';
      const headers = f.agent.headers;
      const initial = await request.post(estimate, {
        headers,
        data: { minutes: 480 },
      });
      expect(initial.ok()).toBeTruthy();
      const startTime = new Date(Date.now() - 1800000);
      const save = await request.post(url + '/worklogs', {
        headers,
        data: {
          contractId: f.contract.id,
          startTime,
          endTime: new Date(),
          description: 'Ajuste do acesso à rede',
        },
      });
      expect(save.status(), await save.text()).toBe(201);
      const read = async () =>
        (await request.get(estimate, { headers })).json();
      const deadline = (hours: number) =>
        new Date(startTime.getTime() + hours * 3600000).toISOString();
      expect(await read()).toMatchObject({
        startedAt: startTime.toISOString(),
        resolveDeadline: deadline(8),
      });
      const revision = await request.post(estimate + '/revisions', {
        headers: f.deskManager.headers,
        data: { minutes: 600, reason: 'Necessário revisar o segundo roteador' },
      });
      expect(revision.ok()).toBeTruthy();
      expect(await read()).toMatchObject({
        startedAt: startTime.toISOString(),
        resolveDeadline: deadline(10),
        history: [
          expect.anything(),
          expect.objectContaining({
            previousDeadline: deadline(8),
            resolveDeadline: deadline(10),
          }),
        ],
      });
      await f.db.ticket.update({
        where: { id: f.ticket.id },
        data: { agentId: f.limited.id },
      });
      const secondStart = await request.post(estimate, {
        headers: f.limited.headers,
        data: { minutes: 90 },
      });
      expect(secondStart.status()).toBe(409);
      const finalRevision = await request.post(estimate + '/revisions', {
        headers: f.deskManager.headers,
        data: {
          minutes: 660,
          reason: 'Validar permissões após troca de responsável',
        },
      });
      expect(finalRevision.status()).toBe(201);
      expect(await read()).toMatchObject({
        startedAt: startTime.toISOString(),
        resolveDeadline: deadline(11),
        history: [
          { previousMinutes: null, minutes: 480 },
          { previousMinutes: 480, minutes: 600 },
          {
            previousMinutes: 600,
            minutes: 660,
            previousDeadline: deadline(10),
            resolveDeadline: deadline(11),
          },
        ],
      });
    } finally {
      await f.dispose();
    }
  });
}
