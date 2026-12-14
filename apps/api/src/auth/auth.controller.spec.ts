import { Test } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { TwoFactorService } from '../two-factor/two-factor.service';
import { PermissionsService } from '../permissions/permissions.service';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: { login: jest.Mock };
  let usersService: {
    create: jest.Mock;
    findByEmail: jest.Mock;
    changePassword: jest.Mock;
    updateProfile: jest.Mock;
    findById: jest.Mock;
    toSafeUser: jest.Mock;
  };
  let permissionsService: {
    getEffectivePermissions: jest.Mock;
    canViewTicketValues: jest.Mock;
    canEditWorklogStartTime: jest.Mock;
    canReleaseWorklogWithoutSchedule: jest.Mock;
    canReleaseWorklogs: jest.Mock;
    canDeleteTickets: jest.Mock;
  };

  const mockSafeUser = {
    id: 'user-1',
    name: 'Jane Doe',
    email: 'jane@example.com',
    role: 'AGENT',
  };

  beforeEach(async () => {
    authService = {
      login: jest.fn().mockResolvedValue({ access_token: 'signed-jwt-token' }),
    };
    usersService = {
      create: jest.fn().mockResolvedValue(mockSafeUser),
      findByEmail: jest.fn(),
      changePassword: jest.fn().mockResolvedValue(mockSafeUser),
      updateProfile: jest.fn().mockResolvedValue(mockSafeUser),
      findById: jest.fn().mockResolvedValue(mockSafeUser),
      toSafeUser: jest.fn((user: typeof mockSafeUser) => user),
    };
    permissionsService = {
      getEffectivePermissions: jest
        .fn()
        .mockResolvedValue(new Set(['MANAGE_USERS'])),
      canViewTicketValues: jest.fn().mockResolvedValue(false),
      canEditWorklogStartTime: jest.fn().mockResolvedValue(false),
      canReleaseWorklogWithoutSchedule: jest.fn().mockResolvedValue(false),
      canReleaseWorklogs: jest.fn().mockResolvedValue(false),
      canDeleteTickets: jest.fn().mockResolvedValue(false),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: UsersService, useValue: usersService },
        { provide: PermissionsService, useValue: permissionsService },
        {
          provide: TwoFactorService,
          useValue: {
            challengeFor: jest.fn().mockResolvedValue(null),
            completeChallenge: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = moduleRef.get(AuthController);
  });

  describe('login', () => {
    it('should return an access token for an authenticated request', async () => {
      const req = { user: mockSafeUser };

      const result = await controller.login(req as never);

      expect(authService.login).toHaveBeenCalledWith(mockSafeUser);
      expect(result).toEqual({ access_token: 'signed-jwt-token' });
    });
  });

  describe('register', () => {
    it('should create a new user and return it without the password', async () => {
      const dto = {
        name: 'Jane Doe',
        email: 'jane@example.com',
        password: 'plain-password',
      };

      const result = await controller.register(dto);

      expect(usersService.create).toHaveBeenCalledWith({
        ...dto,
        role: 'CLIENT',
      });
      expect(result).toEqual(mockSafeUser);
      expect(result).not.toHaveProperty('password');
    });

    it('should always register with CLIENT role, ignoring any client-supplied role', async () => {
      // RegisterDto has no `role` field, but simulate an attacker who
      // manages to smuggle one onto the parsed object (e.g. before a
      // global ValidationPipe strips it) — the controller must never
      // forward it to UsersService.create.
      const maliciousDto = {
        name: 'Attacker',
        email: 'attacker@example.com',
        password: 'plain-password',
        role: 'ADMIN',
      } as unknown as { name: string; email: string; password: string };

      await controller.register(maliciousDto);

      expect(usersService.create).toHaveBeenCalledWith(
        expect.objectContaining({ role: 'CLIENT' }),
      );
      expect(usersService.create).not.toHaveBeenCalledWith(
        expect.objectContaining({ role: 'ADMIN' }),
      );
    });
  });

  describe('changePassword', () => {
    it('calls usersService.changePassword with the authenticated user id', async () => {
      const req = { user: mockSafeUser };
      const dto = { currentPassword: 'old-pass', newPassword: 'new-pass-123' };

      const result = await controller.changePassword(req as never, dto);

      expect(usersService.changePassword).toHaveBeenCalledWith(
        mockSafeUser.id,
        dto.currentPassword,
        dto.newPassword,
      );
      // DMTE-551: a sessão que trocou a senha recebe um token novo.
      expect(authService.login).toHaveBeenCalledWith(mockSafeUser);
      expect(result).toEqual({
        message: 'Password updated successfully',
        access_token: 'signed-jwt-token',
      });
    });
  });

  describe('getProfile', () => {
    it('returns the safe user record plus effective permissions for a non-admin', async () => {
      usersService.findById = jest.fn().mockResolvedValue(mockSafeUser);
      const req = { user: mockSafeUser };

      const result = await controller.getProfile(req as never);

      expect(usersService.findById).toHaveBeenCalledWith(mockSafeUser.id);
      expect(permissionsService.getEffectivePermissions).toHaveBeenCalledWith(
        mockSafeUser.id,
      );
      expect(result).toEqual({
        ...mockSafeUser,
        isAdmin: false,
        isRbacPermissionOnly: false,
        permissions: ['MANAGE_USERS'],
        canViewTicketValues: false,
        canEditWorklogStartTime: false,
        canReleaseWorklogWithoutSchedule: false,
        canReleaseWorklogs: false,
        canDeleteTickets: false,
      });
    });

    it('#552: ADMIN recebe as permissões reais dos grupos dele, e continua isAdmin', async () => {
      const adminUser = { ...mockSafeUser, id: 'admin-1', role: 'ADMIN' };
      usersService.findById = jest.fn().mockResolvedValue(adminUser);
      permissionsService.getEffectivePermissions.mockResolvedValue(
        new Set(['MANAGE_USERS', 'MANAGE_PERMISSION_GROUPS']),
      );
      const req = { user: adminUser };

      const result = await controller.getProfile(req as never);

      expect(permissionsService.getEffectivePermissions).toHaveBeenCalledWith(
        'admin-1',
      );
      expect(result).toEqual({
        ...adminUser,
        isAdmin: true,
        isRbacPermissionOnly: false,
        permissions: ['MANAGE_USERS', 'MANAGE_PERMISSION_GROUPS'],
        canViewTicketValues: false,
        canEditWorklogStartTime: false,
        canReleaseWorklogWithoutSchedule: false,
        canReleaseWorklogs: false,
        canDeleteTickets: false,
      });
    });

    it('marks ADMIN as isAdmin without requiring any PermissionGroup link', async () => {
      const adminUser = { ...mockSafeUser, id: 'admin-1', role: 'ADMIN' };
      usersService.findById = jest.fn().mockResolvedValue(adminUser);
      permissionsService.getEffectivePermissions.mockResolvedValue(new Set());

      const result = await controller.getProfile({ user: adminUser } as never);

      expect(result).toMatchObject({ isAdmin: true, permissions: [] });
    });

    it('AC-04: ADMIN com a permissão no grupo recebe canViewTicketValues verdadeiro', async () => {
      const adminUser = { ...mockSafeUser, id: 'admin-1', role: 'ADMIN' };
      usersService.findById = jest.fn().mockResolvedValue(adminUser);
      permissionsService.canViewTicketValues.mockResolvedValue(true);

      const result = await controller.getProfile({ user: adminUser } as never);

      expect(permissionsService.canViewTicketValues).toHaveBeenCalledWith(
        'admin-1',
      );
      expect(result).toMatchObject({
        isAdmin: true,
        canViewTicketValues: true,
      });
    });

    it('DMTE-560 AC-06: ADMIN sem DELETE_TICKETS no grupo recebe canDeleteTickets falso; com a chave no grupo, verdadeiro', async () => {
      const adminUser = { ...mockSafeUser, id: 'admin-1', role: 'ADMIN' };
      usersService.findById = jest.fn().mockResolvedValue(adminUser);

      const without = await controller.getProfile({ user: adminUser } as never);
      permissionsService.canDeleteTickets.mockResolvedValue(true);
      const withKey = await controller.getProfile({ user: adminUser } as never);

      expect(permissionsService.canDeleteTickets).toHaveBeenCalledWith(
        'admin-1',
      );
      expect(without).toMatchObject({ isAdmin: true, canDeleteTickets: false });
      expect(withKey).toMatchObject({ isAdmin: true, canDeleteTickets: true });
    });

    it('DMTE-462 T5 AC-30: devolve canReleaseWorklogs verdadeiro quando o grupo concede, inclusive ao ADMIN', async () => {
      const adminUser = { ...mockSafeUser, id: 'admin-1', role: 'ADMIN' };
      usersService.findById = jest.fn().mockResolvedValue(adminUser);
      permissionsService.canReleaseWorklogs.mockResolvedValue(true);

      const result = await controller.getProfile({ user: adminUser } as never);

      expect(permissionsService.canReleaseWorklogs).toHaveBeenCalledWith(
        'admin-1',
      );
      expect(result).toMatchObject({ isAdmin: true, canReleaseWorklogs: true });
    });

    it('DMTE-462 T2 AC-12: devolve canReleaseWorklogWithoutSchedule verdadeiro quando o grupo concede, inclusive ao ADMIN', async () => {
      const adminUser = { ...mockSafeUser, id: 'admin-1', role: 'ADMIN' };
      usersService.findById = jest.fn().mockResolvedValue(adminUser);
      permissionsService.canReleaseWorklogWithoutSchedule.mockResolvedValue(
        true,
      );

      const result = await controller.getProfile({ user: adminUser } as never);

      expect(
        permissionsService.canReleaseWorklogWithoutSchedule,
      ).toHaveBeenCalledWith('admin-1');
      expect(result).toMatchObject({
        isAdmin: true,
        canReleaseWorklogWithoutSchedule: true,
      });
    });

    it('DMTE-462 AC-04: devolve canEditWorklogStartTime verdadeiro quando o grupo concede, inclusive ao ADMIN', async () => {
      const adminUser = { ...mockSafeUser, id: 'admin-1', role: 'ADMIN' };
      usersService.findById = jest.fn().mockResolvedValue(adminUser);
      permissionsService.canEditWorklogStartTime.mockResolvedValue(true);

      const result = await controller.getProfile({ user: adminUser } as never);

      expect(permissionsService.canEditWorklogStartTime).toHaveBeenCalledWith(
        'admin-1',
      );
      expect(result).toMatchObject({
        isAdmin: true,
        canEditWorklogStartTime: true,
      });
    });
  });

  describe('updateProfile', () => {
    it('calls usersService.updateProfile with the authenticated user id and returns the updated user', async () => {
      const req = { user: mockSafeUser };
      const dto = { name: 'Jane Updated', email: 'jane.updated@example.com' };
      const updatedUser = { ...mockSafeUser, ...dto };
      usersService.updateProfile.mockResolvedValue(updatedUser);

      const result = await controller.updateProfile(req as never, dto);

      expect(usersService.updateProfile).toHaveBeenCalledWith(
        mockSafeUser.id,
        dto,
      );
      expect(result).toEqual(updatedUser);
    });
  });
});
