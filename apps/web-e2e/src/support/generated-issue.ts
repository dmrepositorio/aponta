import {
  expect,
  type APIRequestContext,
  type APIResponse,
} from '@playwright/test';
import { randomUUID } from 'node:crypto';

export async function verifyGeneratedIssue(
  request: APIRequestContext,
  headers: Record<string, string>,
  post: (route: string, body: object) => Promise<APIResponse>,
  ticketId: string,
  deliveryId: string,
  name: string,
) {
  const base = '/api/tickets/' + ticketId;
  const path = base + '/github-links';
  const repository = 'dmrepositorio/' + name;
  const listing = await (await request.get(path, { headers })).json();
  expect(listing.repositories).toEqual([]);
  expect(listing.issueDestinations).toContainEqual(
    expect.objectContaining({ deliveryId, repository }),
  );
  expect(listing.canCreate).toBe(true);
  const created = await post(base + '/github-issues', {
    requestId: randomUUID(),
    title: 'Primeira issue',
    body: 'Teste do modelo',
    confirmed: true,
    deliveryId,
    repository,
  });
  expect(await created.json()).toMatchObject({ number: 51, linked: true });
  const refreshed = await (await request.get(path, { headers })).json();
  expect(refreshed.links).toEqual([
    expect.objectContaining({
      deliveryId,
      repository,
      number: 51,
      kind: 'ISSUE',
    }),
  ]);
  const unlink = await request.delete(path + '/' + refreshed.links[0].id, {
    headers,
  });
  expect(unlink.ok()).toBe(true);
}
