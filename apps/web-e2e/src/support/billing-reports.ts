import { expect, type APIRequestContext } from '@playwright/test';
export function financialReports(
  request: APIRequestContext,
  headers: Record<string, string>,
  id: { org: string; desk: string },
) {
  const createContract = async (
    type: string,
    fields: Record<string, unknown> = {},
  ) => {
    const response = await request.post('/api/contracts', {
      headers,
      data: {
        organizationId: id.org,
        name: `E2E ${type} ${id.org}`,
        type,
        active: true,
        approved: true,
        startsAt: '2026-10-01T03:00:00Z',
        serviceDeskIds: [id.desk],
        ...fields,
      },
    });
    expect(response.status(), await response.text()).toBe(201);
    return (await response.json()).id as string;
  };
  const commercial = async (contractId: string, month?: string) => {
    const response = await request.get(
      `/api/reports/commercial?contractId=${contractId}${month ? `&month=${month}` : ''}`,
      { headers },
    );
    expect(response.status(), await response.text()).toBe(200);
    return (await response.json())[0];
  };

  async function checkBilling(totalValueCents: number, contractId?: string) {
    const response = await request.get('/api/reports/billing', {
      headers,
      params: {
        view: 'customer',
        startDate: '2026-10-01T03:00:00Z',
        endDate: '2026-11-01T03:00:00Z',
        ...(contractId ? { contractId } : {}),
      },
    });
    expect(response.status(), await response.text()).toBe(200);
    const rows = await response.json();
    const customer = rows.find(
      (item: { organizationId: string }) => item.organizationId === id.org,
    );
    expect(customer).toMatchObject({ monthlyFeeCents: 10000, totalValueCents });
    expect(JSON.stringify(customer)).not.toContain('costCents');
    if (contractId) expect(customer.entries).toHaveLength(1);
    else
      expect(customer.entries).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            kind: 'Empreitada sem competência',
            amountCents: null,
          }),
        ]),
      );
  }
  return { commercial, checkBilling, createContract };
}
