import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { assertPasswordPolicy } from '../auth/password-policy';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { AdminCreateUserDto } from './dto/admin-create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserQueryDto } from './dto/user-query.dto';
import {
  buildUserListWhere,
  hasUserListParams,
  resolveUserPage,
} from './users.list-query';
import { toSafeUser, toUserWithGroups } from './users.mappers';
import {
  EMAIL_IN_USE,
  USER_NOT_FOUND,
  UNIQUE_CONSTRAINT_VIOLATION,
  writeUnique,
} from './users.write-errors';
import {
  USER_GROUPS_INCLUDE,
  type PaginatedUsers,
  type SafeUser,
  type UserWithGroups,
} from './users.types';
import { normalizeEmail } from './dto/transforms';
import type { User } from '@prisma/client';
import {
  DEFAULT_GROUP_KEY,
  findOrCreateDefaultGroup,
} from '../permission-groups/default-permission-groups';
import { TenantHelper } from '../core/security/tenant.helper';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { AGENT_DIRECTORY_ROLES, UserAccess } from './user-access';
import { ScopeAccess } from '../core/security/scope-access';

// Quem importa estes tipos de './users.service' continua funcionando.
export type { PaginatedUsers, SafeUser, UserWithGroups };

const SALT_ROUNDS = 10;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    // Opcional: specs e modulos que montam o service sem a flag seguem com o comportamento por perfil.
    @Optional() private readonly access?: UserAccess,
    @Optional() private readonly scope?: ScopeAccess,
  ) {}

  // E-mail é único sem diferença de caixa (DMTE-550): toda escrita o guarda em minúsculas, então a chave única
  // acha quase sempre. A varredura insensível só roda quando ela não acha (dado legado de caixa mista).
  async findByEmail(email: string): Promise<User | null> {
    const normalized = normalizeEmail(email);
    return (
      (await this.prisma.user.findUnique({ where: { email: normalized } })) ??
      this.prisma.user.findFirst({
        where: { email: { equals: normalized, mode: 'insensitive' } },
      })
    );
  }

  async findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async create(dto: CreateUserDto): Promise<SafeUser> {
    const existing = await this.findByEmail(dto.email);
    if (existing) {
      throw new ConflictException('Email already in use');
    }

    assertPasswordPolicy(dto.password, dto);
    const hashedPassword = await bcrypt.hash(dto.password, SALT_ROUNDS);

    let user: User;
    try {
      user = await this.prisma.user.create({
        data: {
          name: dto.name,
          email: dto.email,
          password: hashedPassword,
          ...(dto.role ? { role: dto.role } : {}),
        },
      });
    } catch (error) {
      // Two concurrent registrations can both pass the findByEmail check
      // above (TOCTOU race). Translate the resulting unique-constraint
      // violation from the database into the same clean 409 the pre-check
      // produces, instead of letting a raw Prisma error surface as a 500.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === UNIQUE_CONSTRAINT_VIOLATION
      ) {
        throw new ConflictException('Email already in use');
      }
      throw error;
    }

    await this.linkToDefaultPermissionGroup(user);

    return this.toSafeUser(user);
  }

  // DMTE-133: sem isto, PermissionsService.getEffectivePermissions não
  // encontra nenhum PermissionGroup vinculado a um usuário recém-criado e
  // ele nasce sem nenhuma permissão (ADMIN tem bypass no PermissionsGuard,
  // os demais papéis não) — reusa o mesmo mapeamento Role -> grupo padrão
  // que o seed usa para os 2 usuários fixos (find-or-create pela `defaultKey`,
  // #533: o nome do grupo pode ser renomeado sem quebrar o vínculo).
  private async linkToDefaultPermissionGroup(user: User): Promise<void> {
    const groupId = await this.defaultGroupId(this.prisma, user.role);
    await this.prisma.permissionGroupUser.create({
      data: { permissionGroupId: groupId, userId: user.id },
    });
  }

  private defaultGroupId(
    db: Pick<PrismaService, 'permissionGroup'>,
    role: Role,
  ): Promise<string> {
    return findOrCreateDefaultGroup(db, role);
  }

  /**
   * Cadastro pelo administrador (DMTE-550): sem senha, o usuário nasce com convite pendente.
   * Vincula o grupo de permissões padrão do tipo mais os escolhidos; tudo numa transação.
   */
  async createByAdmin(dto: AdminCreateUserDto): Promise<UserWithGroups> {
    if (await this.findByEmail(dto.email)) {
      throw new ConflictException(EMAIL_IN_USE);
    }
    const extraGroupIds = dto.permissionGroupIds ?? [];
    await this.assertPermissionGroupsExist(extraGroupIds);

    const id = await writeUnique(() =>
      this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            name: dto.name,
            email: dto.email,
            password: null,
            ...(dto.role ? { role: dto.role } : {}),
            phone: dto.phone ?? null,
            extension: dto.extension ?? null,
            organizationId: dto.organizationId ?? null,
            technicalGroupId: dto.technicalGroupId ?? null,
          },
        });
        const groupIds = new Set([
          await this.defaultGroupId(tx, user.role),
          ...extraGroupIds,
        ]);
        await tx.permissionGroupUser.createMany({
          data: [...groupIds].map((permissionGroupId) => ({
            permissionGroupId,
            userId: user.id,
          })),
        });
        return user.id;
      }),
    );
    return this.findOne(id);
  }

  private async assertPermissionGroupsExist(ids: string[]): Promise<void> {
    const unique = [...new Set(ids)];
    if (!unique.length) return;
    const found = await this.prisma.permissionGroup.count({
      where: { id: { in: unique } },
    });
    if (found !== unique.length)
      throw new BadRequestException('Grupo de permissões inexistente');
  }

  toSafeUser(user: User): SafeUser {
    return toSafeUser(user);
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<SafeUser> {
    const user = await this.findById(userId);
    if (!user || !user.password) {
      // Same error as a wrong password: never reveal whether the user
      // exists to a caller who only has a (possibly stale) JWT.
      throw new UnauthorizedException('Current password is incorrect');
    }

    const isCurrentPasswordValid = await bcrypt.compare(
      currentPassword,
      user.password,
    );
    if (!isCurrentPasswordValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    assertPasswordPolicy(newPassword, user);
    const hashedNewPassword = await bcrypt.hash(newPassword, SALT_ROUNDS);
    // A versão sobe: os outros tokens deixam de valer; quem trocou recebe um novo (AuthController).
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedNewPassword, passwordVersion: { increment: 1 } },
    });
    return this.toSafeUser(updated);
  }

  async updateProfile(
    userId: string,
    data: { name: string; email: string },
  ): Promise<SafeUser> {
    try {
      const user = await this.prisma.user.update({
        where: { id: userId },
        data: { name: data.name, email: data.email },
      });
      return this.toSafeUser(user);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === UNIQUE_CONSTRAINT_VIOLATION
      ) {
        throw new ConflictException('Email already in use');
      }
      throw error;
    }
  }

  async findAll(
    query: UserQueryDto,
  ): Promise<UserWithGroups[] | PaginatedUsers> {
    const where = buildUserListWhere(query);

    if (!hasUserListParams(query)) {
      const users = await this.prisma.user.findMany({
        where,
        orderBy: { name: 'asc' },
        include: USER_GROUPS_INCLUDE,
      });
      return users.map((user) => toUserWithGroups(user));
    }

    const { page, pageSize } = resolveUserPage(query);

    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { name: 'asc' },
        include: USER_GROUPS_INCLUDE,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      data: users.map((user) => toUserWithGroups(user)),
      meta: {
        total,
        page,
        pageSize,
        totalPages: Math.max(Math.ceil(total / pageSize), 1),
      },
    };
  }

  async findOne(id: string): Promise<UserWithGroups> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: USER_GROUPS_INCLUDE,
    });
    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }
    return toUserWithGroups(user);
  }

  /**
   * Edição pelo administrador (DMTE-550). Trocar o tipo não mexe nos grupos de permissões; só
   * `permissionGroupIds` os substitui. `canChangeRole` vem da permissão CHANGE_USER_ROLE.
   */
  async update(
    id: string,
    dto: UpdateUserDto,
    canChangeRole: boolean,
  ): Promise<UserWithGroups> {
    const current = await this.findById(id);
    if (!current) throw new NotFoundException(USER_NOT_FOUND);
    if (dto.role !== undefined && dto.role !== current.role && !canChangeRole) {
      throw new ForbiddenException(
        'Sem permissão para alterar o tipo do usuário',
      );
    }
    if (dto.email !== undefined) {
      const other = await this.findByEmail(dto.email);
      if (other && other.id !== id) throw new ConflictException(EMAIL_IN_USE);
    }
    await this.assertPermissionGroupsExist(dto.permissionGroupIds ?? []);
    await this.assertKeepsAdmin(id, dto);

    const { permissionGroupIds, ...rest } = dto;
    // Só o que veio no corpo muda: campo ausente não pode virar `undefined` na gravação.
    const fields = Object.fromEntries(
      Object.entries(rest).filter(([, value]) => value !== undefined),
    );
    await writeUnique(() =>
      this.prisma.user.update({
        where: { id },
        data: {
          ...fields,
          ...(permissionGroupIds
            ? {
                permissionGroupLinks: {
                  deleteMany: {},
                  create: [...new Set(permissionGroupIds)].map(
                    (permissionGroupId) => ({ permissionGroupId }),
                  ),
                },
              }
            : {}),
        },
      }),
    );
    return this.findOne(id);
  }

  /**
   * Lote 2h (#578): a edicao nao pode deixar o sistema sem administrador ativo. Sai da condicao quem perde o
   * grupo Administrador (`permissionGroupIds` sem ele) e/ou, com a flag desligada, o perfil ADMIN; so barra se nao
   * sobrar administrador por nenhum dos dois criterios.
   */
  private async assertKeepsAdmin(
    id: string,
    dto: UpdateUserDto,
  ): Promise<void> {
    if (!this.access) return;
    const keepsRole =
      this.access.isPermissionOnly() ||
      dto.role === undefined ||
      dto.role === Role.ADMIN;
    let keepsGroup = dto.permissionGroupIds === undefined;
    if (!keepsGroup) {
      const adminGroup = await this.prisma.permissionGroup.findUnique({
        where: { defaultKey: DEFAULT_GROUP_KEY[Role.ADMIN] },
        select: { id: true },
      });
      keepsGroup =
        adminGroup !== null && dto.permissionGroupIds!.includes(adminGroup.id);
    }
    if (keepsRole && keepsGroup) return;
    await this.access.assertAdminRemains(this.prisma, [id], {
      group: !keepsGroup,
      role: !keepsRole,
    });
  }

  /** Quem conta como administrador ativo: membro do grupo protegido (flag ligada) ou perfil ADMIN (hoje). */
  private adminWhere(): Prisma.UserWhereInput {
    return (
      this.access?.protectedAdminWhere() ?? { role: Role.ADMIN, active: true }
    );
  }

  /** O lote inativa algum administrador ativo? Por grupo com a flag ligada; por perfil, sobre o que ja foi lido, sem ela. */
  private async touchesAdmins(
    tx: Prisma.TransactionClient,
    found: User[],
    ids: string[],
  ): Promise<boolean> {
    const byGroup = this.access?.protectedAdminWhere();
    if (!byGroup) return found.some((u) => u.role === Role.ADMIN && u.active);
    return (
      (await tx.user.count({ where: { ...byGroup, id: { in: ids } } })) > 0
    );
  }

  async setActive(
    id: string,
    active: boolean,
    actorId: string,
  ): Promise<SafeUser> {
    const [user] = await this.setActiveMany([id], active, actorId);
    return user;
  }

  /**
   * Ativar/inativar vale na hora e em lote, tudo ou nada (DMTE-550). Inativar: ninguém inativa a si
   * mesmo nem deixa o sistema sem ADMIN ativo (a regra olha o conjunto inteiro).
   * shortcut: sem isolamento serializável; duas inativações simultâneas de admins distintos podem
   * passar juntas. Subir o isolamento se o volume de administradores crescer.
   */
  async setActiveMany(
    ids: string[],
    active: boolean,
    actorId: string,
  ): Promise<SafeUser[]> {
    const unique = [...new Set(ids)];
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.user.findMany({ where: { id: { in: unique } } });
      if (found.length !== unique.length)
        throw new NotFoundException(USER_NOT_FOUND);
      if (!active) {
        if (unique.includes(actorId)) {
          throw new ConflictException('Você não pode inativar a si mesmo.');
        }
        if (await this.touchesAdmins(tx, found, unique)) {
          const remaining = await tx.user.count({
            where: { ...this.adminWhere(), id: { notIn: unique } },
          });
          if (remaining === 0)
            throw new ConflictException(
              'Não é possível inativar o último administrador ativo.',
            );
        }
      }
      await tx.user.updateMany({
        where: { id: { in: unique } },
        data: { active },
      });
      const updated = await tx.user.findMany({
        where: { id: { in: unique } },
        orderBy: { name: 'asc' },
      });
      return updated.map((user) => this.toSafeUser(user));
    });
  }

  /**
   * "Atendente" picker for the ticket Busca avançada / assignment UI
   * (SPEC DMTE-137 D8/T4). The team (ADMIN, AGENT_MASTER, AGENT) sees every
   * agent with no desk scoping: until #711 only ADMIN did, and the owner
   * decided on #498 that the whole team sees everyone. Clients only see
   * agents of the service desks they can themselves access, reusing the
   * exact same scope `TenantHelper.getServiceDeskWhere` applies to
   * ticket/desk visibility.
   */
  async findAgents(
    currentUser: CurrentUserPayload,
    // deskId restringe a lista à mesa do ticket no seletor de atribuição (DET-17).
    deskId?: string,
  ): Promise<SafeUser[]> {
    const roleFilter: Prisma.UserWhereInput = {
      ...(this.access?.agentsWhere() ?? {
        role: { in: [Role.AGENT, Role.AGENT_MASTER, Role.ADMIN] },
      }),
      // Inativo e convite pendente não são atribuíveis (DMTE-550); o nome em ticket antigo segue legível.
      active: true,
      password: { not: null },
    };

    // Filtra pelos agentes diretamente vinculados à mesa ou via grupo de atendentes.
    // As relações do schema: User.serviceDesks (@relation AgentServiceDesks) e
    // User.agentGroups (@relation AgentGroupMembers) → AgentGroup.serviceDesks.
    const deskFilter: Prisma.UserWhereInput | undefined = deskId
      ? {
          OR: [
            { serviceDesks: { some: { id: deskId } } },
            {
              agentGroups: {
                some: { serviceDesks: { some: { id: deskId } } },
              },
            },
          ],
        }
      : undefined;

    const seesAllAgents = this.access
      ? await this.access.canViewAgentDirectory(currentUser)
      : AGENT_DIRECTORY_ROLES.includes(currentUser.role);
    if (seesAllAgents) {
      // AND só quando há deskFilter: evita colisão de chave (security review DET-17).
      // Sem deskFilter mantém o where flat para compatibilidade com os testes de caracterização.
      const users = await this.prisma.user.findMany({
        where: deskFilter ? { AND: [roleFilter, deskFilter] } : roleFilter,
        orderBy: { name: 'asc' },
      });
      return users.map((user) => this.toSafeUser(user));
    }

    const desks = await this.prisma.serviceDesk.findMany({
      where: this.scope
        ? await this.scope.serviceDeskWhere(currentUser)
        : TenantHelper.getServiceDeskWhere(currentUser),
      select: {
        agents: { select: { id: true } },
        agentGroups: { select: { members: { select: { id: true } } } },
      },
    });
    const agentIds = new Set<string>();
    for (const desk of desks) {
      desk.agents.forEach((agent) => agentIds.add(agent.id));
      desk.agentGroups.forEach((group) =>
        group.members.forEach((member) => agentIds.add(member.id)),
      );
    }

    const idFilter: Prisma.UserWhereInput = {
      id: { in: Array.from(agentIds) },
    };
    // AND só quando há deskFilter: evita colisão de chave (security review DET-17).
    const users = await this.prisma.user.findMany({
      where: deskFilter
        ? { AND: [roleFilter, idFilter, deskFilter] }
        : { ...roleFilter, ...idFilter },
      orderBy: { name: 'asc' },
    });
    return users.map((user) => this.toSafeUser(user));
  }
}
