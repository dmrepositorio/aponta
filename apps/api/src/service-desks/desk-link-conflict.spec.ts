import { ConflictException } from '@nestjs/common';
import { ServiceDesksService } from './service-desks.service';

// Issue #926: duas abas abertas antes da mudança; a segunda apagava o vínculo salvo pela primeira.
describe('vínculos da mesa editados em duas abas', () => {
  const linked = {
    id: 'desk-1',
    organizations: [{ id: 'org-a' }, { id: 'org-b' }],
  };
  const prisma = {
    serviceDesk: { findUnique: jest.fn(), update: jest.fn() },
    organizationDeskEvent: { createMany: jest.fn() },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };
  const service = new ServiceDesksService(prisma as never, {} as never);

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.serviceDesk.findUnique.mockResolvedValue(linked);
    prisma.$transaction.mockImplementation((run) => run(prisma));
  });

  it('recusa quando a tela partiu de vínculos que já mudaram', async () => {
    await expect(
      service.update('desk-1', {
        organizationIds: ['org-a', 'org-c'],
        expectedOrganizationIds: ['org-a'],
      } as never),
    ).rejects.toThrow(
      new ConflictException(
        'Vínculos alterados simultaneamente; recarregue a mesa',
      ),
    );
    expect(prisma.serviceDesk.update).not.toHaveBeenCalled();
  });

  it('grava quando os vínculos são os que a tela carregou, em qualquer ordem', async () => {
    await service.update('desk-1', {
      organizationIds: ['org-a', 'org-b', 'org-c'],
      expectedOrganizationIds: ['org-b', 'org-a'],
    } as never);
    const { data } = prisma.serviceDesk.update.mock.calls[0][0];
    expect(data.organizations.set).toHaveLength(3);
    expect(data).not.toHaveProperty('expectedOrganizationIds');
  });

  it('sem a lista esperada mantém o comportamento anterior', async () => {
    await service.update('desk-1', { organizationIds: ['org-a'] });
    expect(prisma.serviceDesk.update).toHaveBeenCalled();
  });
});
