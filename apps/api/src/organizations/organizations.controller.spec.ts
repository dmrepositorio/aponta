import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';
import { CnpjLookupService } from './cnpj-lookup.service';
import { PERMISSIONS_KEY } from '../auth/decorators/require-permission.decorator';
import { PermissionsService } from '../permissions/permissions.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';

const mockOrganizationsService = {
  create: jest.fn(),
  findAll: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
  deletionCheck: jest.fn(),
  addAddress: jest.fn(),
  removeAddress: jest.fn(),
  addContact: jest.fn(),
  removeContact: jest.fn(),
  linkServiceDesk: jest.fn(),
  unlinkServiceDesk: jest.fn(),
  createAgentGroup: jest.fn(),
  updateAgentGroup: jest.fn(),
  removeAgentGroup: jest.fn(),
};

const mockPermissions = {
  hasPermission: jest.fn(),
  canDeleteTickets: jest.fn(),
};
const mockFlags = { isRbacPermissionOnly: jest.fn() };

const mockCnpjLookupService = {
  lookup: jest.fn(),
};

describe('OrganizationsController', () => {
  let controller: OrganizationsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrganizationsController],
      providers: [
        { provide: OrganizationsService, useValue: mockOrganizationsService },
        { provide: CnpjLookupService, useValue: mockCnpjLookupService },
        { provide: PermissionsService, useValue: mockPermissions },
        { provide: FeatureFlagsService, useValue: mockFlags },
        Reflector,
      ],
    }).compile();

    controller = module.get<OrganizationsController>(OrganizationsController);
    jest.clearAllMocks();
  });

  it('is defined', () => {
    expect(controller).toBeDefined();
  });

  describe('@RequirePermission metadata', () => {
    it.each([
      ['create'],
      ['update'],
      ['remove'],
      ['deletionCheck'],
      ['lookupCnpj'],
      ['addAddress'],
      ['removeAddress'],
      ['addContact'],
      ['removeContact'],
      ['linkServiceDesk'],
      ['unlinkServiceDesk'],
      ['createAgentGroup'],
      ['updateAgentGroup'],
      ['removeAgentGroup'],
    ])('requires MANAGE_CLIENTS_AND_RESOURCE_GROUPS on %s', (methodName) => {
      expect(
        Reflect.getMetadata(PERMISSIONS_KEY, (controller as any)[methodName]),
      ).toEqual(['MANAGE_CLIENTS_AND_RESOURCE_GROUPS']);
    });

    it('findAll has NO permission restriction (any authenticated user)', () => {
      expect(
        Reflect.getMetadata(PERMISSIONS_KEY, controller.findAll),
      ).toBeUndefined();
    });

    it('findOne has NO permission restriction (any authenticated user)', () => {
      expect(
        Reflect.getMetadata(PERMISSIONS_KEY, controller.findOne),
      ).toBeUndefined();
    });
  });

  describe('create', () => {
    it('delegates to the service with the given dto', async () => {
      const dto = { name: 'Acme Corp' } as any;
      mockOrganizationsService.create.mockResolvedValue({
        id: 'org-1',
        ...dto,
      });

      const result = await controller.create(dto);

      expect(mockOrganizationsService.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual({ id: 'org-1', ...dto });
    });
  });

  describe('findAll', () => {
    it('delegates to the service without filter when no query param', async () => {
      mockOrganizationsService.findAll.mockResolvedValue([{ id: 'org-1' }]);

      const result = await controller.findAll();

      expect(mockOrganizationsService.findAll).toHaveBeenCalledWith(undefined);
      expect(result).toEqual([{ id: 'org-1' }]);
    });

    it('converts active=true query param to boolean true (Tiflux-parity, issue #56)', async () => {
      mockOrganizationsService.findAll.mockResolvedValue([
        { id: 'org-1', active: true },
      ]);

      const result = await controller.findAll('true');

      expect(mockOrganizationsService.findAll).toHaveBeenCalledWith(true);
      expect(result).toEqual([{ id: 'org-1', active: true }]);
    });

    it('converts active=false query param to boolean false', async () => {
      mockOrganizationsService.findAll.mockResolvedValue([
        { id: 'org-2', active: false },
      ]);

      const result = await controller.findAll('false');

      expect(mockOrganizationsService.findAll).toHaveBeenCalledWith(false);
      expect(result).toEqual([{ id: 'org-2', active: false }]);
    });
  });

  describe('findOne', () => {
    it('delegates to the service with the given id', async () => {
      mockOrganizationsService.findOne.mockResolvedValue({ id: 'org-1' });

      const result = await controller.findOne('org-1');

      expect(mockOrganizationsService.findOne).toHaveBeenCalledWith('org-1');
      expect(result).toEqual({ id: 'org-1' });
    });
  });

  describe('update', () => {
    it('delegates to the service with id and dto', async () => {
      const dto = { name: 'New Name' } as any;
      mockOrganizationsService.update.mockResolvedValue({
        id: 'org-1',
        ...dto,
      });

      const result = await controller.update('org-1', dto);

      expect(mockOrganizationsService.update).toHaveBeenCalledWith(
        'org-1',
        dto,
      );
      expect(result).toEqual({ id: 'org-1', ...dto });
    });
  });

  describe('remove', () => {
    it('AC-12 e AC-14: entrega ao serviço o id, se o usuário pode excluir tickets (só pelo grupo) e quem é o usuário', async () => {
      mockOrganizationsService.remove.mockResolvedValue({ id: 'org-1' });
      mockPermissions.canDeleteTickets.mockResolvedValue(true);
      mockFlags.isRbacPermissionOnly.mockReturnValue(false);

      const result = await controller.remove('org-1', {
        id: 'user-1',
        role: 'ADMIN',
      } as never);

      expect(mockPermissions.canDeleteTickets).toHaveBeenCalledWith('user-1');
      expect(mockOrganizationsService.remove).toHaveBeenCalledWith(
        'org-1',
        true,
        { id: 'user-1', role: 'ADMIN', mayRemoveAnyWorklog: true },
      );
      expect(result).toEqual({ id: 'org-1' });
    });
  });

  describe('deletionCheck', () => {
    it('AC-08: consulta os ids pedidos sabendo se o usuário pode excluir tickets', async () => {
      mockOrganizationsService.deletionCheck.mockResolvedValue([
        { id: 'org-1', canDelete: true },
      ]);
      mockPermissions.canDeleteTickets.mockResolvedValue(false);
      mockFlags.isRbacPermissionOnly.mockReturnValue(false);

      const result = await controller.deletionCheck(
        { ids: ['org-1', 'org-2'] },
        { id: 'user-1', role: 'AGENT' } as never,
      );

      expect(mockPermissions.canDeleteTickets).toHaveBeenCalledWith('user-1');
      expect(mockOrganizationsService.deletionCheck).toHaveBeenCalledWith(
        ['org-1', 'org-2'],
        false,
        { id: 'user-1', role: 'AGENT', mayRemoveAnyWorklog: false },
      );
      expect(result).toEqual([{ id: 'org-1', canDelete: true }]);
    });
  });

  describe('#542: quem remove qualquer apontamento ao excluir (DELETE_ANY_WORKLOG)', () => {
    const actor = (role: string) => ({ id: 'user-1', role }) as never;
    const removeWith = async (role: string) => {
      mockOrganizationsService.remove.mockResolvedValue({ id: 'org-1' });
      mockPermissions.canDeleteTickets.mockResolvedValue(true);
      await controller.remove('org-1', actor(role));
      return mockOrganizationsService.remove.mock.calls[0][2]
        .mayRemoveAnyWorklog;
    };

    it.each([
      ['ADMIN', true],
      ['AGENT_MASTER', false],
      ['AGENT', false],
      ['CLIENT_MASTER', false],
      ['CLIENT', false],
    ])(
      'flag desligada: %s decide por perfil (%s) e não consulta permissão',
      async (role, expected) => {
        mockFlags.isRbacPermissionOnly.mockReturnValue(false);
        expect(await removeWith(role)).toBe(expected);
        expect(mockPermissions.hasPermission).not.toHaveBeenCalled();
      },
    );

    it.each(['ADMIN', 'AGENT_MASTER', 'AGENT', 'CLIENT_MASTER', 'CLIENT'])(
      'flag ligada: %s decide por DELETE_ANY_WORKLOG, não pelo perfil',
      async (role) => {
        mockFlags.isRbacPermissionOnly.mockReturnValue(true);
        mockPermissions.hasPermission.mockResolvedValue(true);
        expect(await removeWith(role)).toBe(true);
        expect(mockPermissions.hasPermission).toHaveBeenCalledWith(
          'user-1',
          'DELETE_ANY_WORKLOG',
        );
        mockOrganizationsService.remove.mockClear();
        mockPermissions.hasPermission.mockResolvedValue(false);
        expect(await removeWith(role)).toBe(false);
      },
    );

    it('flag ligada: a consulta de exclusão também usa a permissão', async () => {
      mockFlags.isRbacPermissionOnly.mockReturnValue(true);
      mockPermissions.hasPermission.mockResolvedValue(true);
      mockPermissions.canDeleteTickets.mockResolvedValue(true);
      await controller.deletionCheck({ ids: ['org-1'] }, actor('AGENT'));
      expect(mockOrganizationsService.deletionCheck).toHaveBeenCalledWith(
        ['org-1'],
        true,
        { id: 'user-1', role: 'AGENT', mayRemoveAnyWorklog: true },
      );
    });
  });

  describe('lookupCnpj', () => {
    it('delegates to the CnpjLookupService with the given cnpj', async () => {
      const lookupResult = {
        cnpj: '19131243000197',
        legalName: 'Empresa Teste',
      } as any;
      mockCnpjLookupService.lookup.mockResolvedValue(lookupResult);

      const result = await controller.lookupCnpj('19131243000197');

      expect(mockCnpjLookupService.lookup).toHaveBeenCalledWith(
        '19131243000197',
      );
      expect(result).toEqual(lookupResult);
    });
  });

  describe('addAddress', () => {
    it('delegates to the service with id and dto', async () => {
      const dto = { city: 'Sao Paulo' } as any;
      mockOrganizationsService.addAddress.mockResolvedValue({
        id: 'addr-1',
        ...dto,
      });

      const result = await controller.addAddress('org-1', dto);

      expect(mockOrganizationsService.addAddress).toHaveBeenCalledWith(
        'org-1',
        dto,
      );
      expect(result).toEqual({ id: 'addr-1', ...dto });
    });
  });

  describe('removeAddress', () => {
    it('delegates to the service with organization and address id', async () => {
      mockOrganizationsService.removeAddress.mockResolvedValue({
        id: 'addr-1',
      });

      const result = await controller.removeAddress('org-1', 'addr-1');

      expect(mockOrganizationsService.removeAddress).toHaveBeenCalledWith(
        'org-1',
        'addr-1',
      );
      expect(result).toEqual({ id: 'addr-1' });
    });
  });

  describe('addContact', () => {
    it('delegates to the service with id and dto', async () => {
      const dto = { name: 'Jane' } as any;
      mockOrganizationsService.addContact.mockResolvedValue({
        id: 'contact-1',
        ...dto,
      });

      const result = await controller.addContact('org-1', dto);

      expect(mockOrganizationsService.addContact).toHaveBeenCalledWith(
        'org-1',
        dto,
      );
      expect(result).toEqual({ id: 'contact-1', ...dto });
    });
  });

  describe('removeContact', () => {
    it('delegates to the service with organization and contact id', async () => {
      mockOrganizationsService.removeContact.mockResolvedValue({
        id: 'contact-1',
      });

      const result = await controller.removeContact('org-1', 'contact-1');

      expect(mockOrganizationsService.removeContact).toHaveBeenCalledWith(
        'org-1',
        'contact-1',
      );
      expect(result).toEqual({ id: 'contact-1' });
    });
  });

  describe('linkServiceDesk', () => {
    it('delegates to the service with organization and desk id', async () => {
      mockOrganizationsService.linkServiceDesk.mockResolvedValue({
        id: 'org-1',
      });

      const result = await controller.linkServiceDesk('org-1', 'desk-1', {
        id: 'user-1',
        role: Role.ADMIN,
      });

      expect(mockOrganizationsService.linkServiceDesk).toHaveBeenCalledWith(
        'org-1',
        'desk-1',
        'user-1',
      );
      expect(result).toEqual({ id: 'org-1' });
    });
  });

  describe('unlinkServiceDesk', () => {
    it('delegates to the service with organization and desk id', async () => {
      mockOrganizationsService.unlinkServiceDesk.mockResolvedValue({
        id: 'org-1',
      });

      const result = await controller.unlinkServiceDesk('org-1', 'desk-1', {
        id: 'user-1',
        role: Role.ADMIN,
      });

      expect(mockOrganizationsService.unlinkServiceDesk).toHaveBeenCalledWith(
        'org-1',
        'desk-1',
        'user-1',
      );
      expect(result).toEqual({ id: 'org-1' });
    });
  });

  describe('createAgentGroup', () => {
    it('delegates to the service with organization id and dto', async () => {
      const dto = { name: 'Consultor' } as any;
      mockOrganizationsService.createAgentGroup.mockResolvedValue({
        id: 'group-1',
        ...dto,
      });

      const result = await controller.createAgentGroup('org-1', dto);

      expect(mockOrganizationsService.createAgentGroup).toHaveBeenCalledWith(
        'org-1',
        dto,
      );
      expect(result).toEqual({ id: 'group-1', ...dto });
    });
  });

  describe('updateAgentGroup', () => {
    it('delegates to the service with organization id, group id and dto', async () => {
      const dto = { name: 'Novo nome' } as any;
      mockOrganizationsService.updateAgentGroup.mockResolvedValue({
        id: 'group-1',
        ...dto,
      });

      const result = await controller.updateAgentGroup('org-1', 'group-1', dto);

      expect(mockOrganizationsService.updateAgentGroup).toHaveBeenCalledWith(
        'org-1',
        'group-1',
        dto,
      );
      expect(result).toEqual({ id: 'group-1', ...dto });
    });
  });

  describe('removeAgentGroup', () => {
    it('delegates to the service with organization id and group id', async () => {
      mockOrganizationsService.removeAgentGroup.mockResolvedValue({
        id: 'group-1',
      });

      const result = await controller.removeAgentGroup('org-1', 'group-1');

      expect(mockOrganizationsService.removeAgentGroup).toHaveBeenCalledWith(
        'org-1',
        'group-1',
      );
      expect(result).toEqual({ id: 'group-1' });
    });
  });
});
