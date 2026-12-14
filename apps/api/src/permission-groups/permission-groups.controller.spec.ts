import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { PermissionGroupsController } from './permission-groups.controller';
import { PermissionGroupsService } from './permission-groups.service';
import { PERMISSIONS_KEY } from '../auth/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { PermissionsService } from '../permissions/permissions.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';

const mockService = {
  findAll: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  updatePermissions: jest.fn(),
  remove: jest.fn(),
  addUser: jest.fn(),
  removeUser: jest.fn(),
  addTechnicalGroup: jest.fn(),
  removeTechnicalGroup: jest.fn(),
};

describe('PermissionGroupsController', () => {
  let controller: PermissionGroupsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PermissionGroupsController],
      providers: [
        { provide: PermissionGroupsService, useValue: mockService },
        { provide: PermissionsService, useValue: { hasPermission: jest.fn() } },
        {
          provide: FeatureFlagsService,
          useValue: { isRbacPermissionOnly: () => false },
        },
        Reflector,
      ],
    }).compile();

    controller = module.get<PermissionGroupsController>(
      PermissionGroupsController,
    );
    jest.clearAllMocks();
  });

  it('is defined', () => {
    expect(controller).toBeDefined();
  });

  it('registers JwtAuthGuard and PermissionsGuard at the class level', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, PermissionGroupsController),
    ).toEqual([JwtAuthGuard, PermissionsGuard]);
  });

  it('requires MANAGE_PERMISSION_GROUPS on every handler', () => {
    const handlers = [
      controller.getCatalog,
      controller.findAll,
      controller.findOne,
      controller.create,
      controller.update,
      controller.updatePermissions,
      controller.remove,
      controller.addUser,
      controller.removeUser,
      controller.addTechnicalGroup,
      controller.removeTechnicalGroup,
    ];

    for (const handler of handlers) {
      expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual([
        'MANAGE_PERMISSION_GROUPS',
      ]);
    }
  });

  describe('delegation', () => {
    it('getCatalog returns the static permission catalog', () => {
      const catalog = controller.getCatalog();
      expect(Array.isArray(catalog)).toBe(true);
      expect(catalog.length).toBeGreaterThan(0);
    });

    it('getCatalog expõe as chaves das decisões abertas do lote 1i (#588) com rótulo em português, para a tela de permissões', () => {
      const catalog = controller.getCatalog();
      const expected: Record<string, string> = {
        RELEASE_PENDING_APPROVAL_TICKETS:
          'Liberar chamado em aprovação pendente',
        VIEW_ALLOWED_STATUSES:
          'Receber a lista de status permitidos no chamado',
        CREATE_APPOINTMENTS_ON_AGENDA: 'Criar compromissos na agenda',
      };
      for (const [key, label] of Object.entries(expected)) {
        expect(catalog.filter((p) => p.key === key)).toEqual([
          { key, category: 'TECHNICAL', label },
        ]);
      }
    });

    it('findAll delegates to the service', async () => {
      await controller.findAll();
      expect(mockService.findAll).toHaveBeenCalled();
    });

    it('findOne delegates to the service with the id', async () => {
      await controller.findOne('g-1');
      expect(mockService.findOne).toHaveBeenCalledWith('g-1');
    });

    it('create delegates to the service with the dto', async () => {
      const dto = { name: 'Consultor' };
      await controller.create(dto as any);
      expect(mockService.create).toHaveBeenCalledWith(dto);
    });

    it('update delegates to the service with id and dto', async () => {
      const dto = { name: 'Novo nome' };
      await controller.update('g-1', dto as any);
      expect(mockService.update).toHaveBeenCalledWith('g-1', dto);
    });

    it('updatePermissions delegates to the service with id and dto', async () => {
      const dto = { permissions: ['MANAGE_USERS'] };
      await controller.updatePermissions('g-1', dto as any);
      expect(mockService.updatePermissions).toHaveBeenCalledWith('g-1', dto);
    });

    it('remove delegates to the service with the id', async () => {
      await controller.remove('g-1');
      expect(mockService.remove).toHaveBeenCalledWith('g-1');
    });

    it('addUser delegates to the service with group and user ids', async () => {
      await controller.addUser('g-1', 'u-1');
      expect(mockService.addUser).toHaveBeenCalledWith('g-1', 'u-1');
    });

    it('removeUser delegates to the service with group and user ids', async () => {
      await controller.removeUser('g-1', 'u-1');
      expect(mockService.removeUser).toHaveBeenCalledWith('g-1', 'u-1');
    });

    it('addTechnicalGroup delegates to the service with group and technical-group ids', async () => {
      await controller.addTechnicalGroup('g-1', 't-1');
      expect(mockService.addTechnicalGroup).toHaveBeenCalledWith('g-1', 't-1');
    });

    it('removeTechnicalGroup delegates to the service with group and technical-group ids', async () => {
      await controller.removeTechnicalGroup('g-1', 't-1');
      expect(mockService.removeTechnicalGroup).toHaveBeenCalledWith(
        'g-1',
        't-1',
      );
    });
  });
});
