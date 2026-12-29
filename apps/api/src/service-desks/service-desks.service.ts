import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateServiceDeskDto } from './dto/create-service-desk.dto';
import { UpdateServiceDeskDto } from './dto/update-service-desk.dto';
import { UpdateBusinessHoursDto } from './dto/update-business-hours.dto';
import { HolidaysImportService } from './holidays-import.service';
import {
  DEFAULT_DESK_PRIORITIES,
  DEFAULT_DESK_SECTIONS,
  DEFAULT_DESK_STAGES,
  DESK_INCLUDE,
} from './desk-defaults';
import { TenantHelper } from '../core/security/tenant.helper';
import { ScopeAccess } from '../core/security/scope-access';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';

@Injectable()
export class ServiceDesksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly holidaysImportService: HolidaysImportService,
    @Optional() private readonly scope?: ScopeAccess,
  ) {}

  async create(createServiceDeskDto: CreateServiceDeskDto, createdBy?: string) {
    const {
      agentIds,
      organizationIds,
      agentGroupIds,
      priorities: _priorities,
      ticketSections: _ticketSections,
      ...data
    } = createServiceDeskDto;
    const persist = (db: Prisma.TransactionClient) =>
      db.serviceDesk.create({
        data: {
          ...data,
          ...(agentIds && {
            agents: { connect: agentIds.map((id) => ({ id })) },
          }),
          ...(organizationIds && {
            organizations: { connect: organizationIds.map((id) => ({ id })) },
          }),
          ...(agentGroupIds && {
            agentGroups: { connect: agentGroupIds.map((id) => ({ id })) },
          }),
          priorities: { create: DEFAULT_DESK_PRIORITIES },
          ticketSections: { create: DEFAULT_DESK_SECTIONS },
          stages: { create: DEFAULT_DESK_STAGES },
        },
        include: DESK_INCLUDE,
      });
    const desk = organizationIds?.length
      ? await this.prisma.$transaction(async (db) => {
          for (const orgId of [...new Set(organizationIds)].sort())
            await db.$queryRaw(
              Prisma.sql`SELECT id FROM "Organization" WHERE id = ${orgId} FOR UPDATE`,
            );
          const created = await persist(db);
          await db.organizationDeskEvent.createMany({
            data: [...new Set(organizationIds)].map((organizationId) => ({
              organizationId,
              serviceDeskId: created.id,
              linked: true,
              createdBy,
            })),
          });
          return created;
        })
      : await persist(this.prisma);
    const [initial, final] = await Promise.all([
      this.prisma.ticketStage.findFirst({
        where: { serviceDeskId: desk.id, isInitial: true },
      }),
      this.prisma.ticketStage.findFirst({
        where: { serviceDeskId: desk.id, isFinal: true },
      }),
    ]);
    if (initial && final) {
      await this.prisma.ticketStageTransition.create({
        data: { fromStageId: initial.id, toStageId: final.id },
      });
    }
    return desk;
  }

  async findAll(user: CurrentUserPayload) {
    return this.prisma.serviceDesk.findMany({
      where: this.scope
        ? await this.scope.serviceDeskWhere(user)
        : TenantHelper.getServiceDeskWhere(user),
      include: DESK_INCLUDE,
    });
  }

  async findOne(id: string) {
    const serviceDesk = await this.prisma.serviceDesk.findUnique({
      where: { id },
      include: DESK_INCLUDE,
    });
    if (!serviceDesk) {
      throw new NotFoundException(`ServiceDesk with ID ${id} not found`);
    }
    return serviceDesk;
  }

  async update(
    id: string,
    updateServiceDeskDto: UpdateServiceDeskDto,
    createdBy?: string,
  ) {
    const serviceDesk = await this.prisma.serviceDesk.findUnique({
      where: { id },
      include: { organizations: { select: { id: true } } },
    });
    if (!serviceDesk) {
      throw new NotFoundException(`ServiceDesk with ID ${id} not found`);
    }

    const {
      agentIds,
      organizationIds: requestedIds,
      expectedOrganizationIds,
      agentGroupIds,
      priorities,
      ticketSections,
      ...data
    } = updateServiceDeskDto;
    if (requestedIds === null)
      throw new BadRequestException('Lista de clientes inválida');
    const organizationIds =
      requestedIds === undefined ? undefined : [...new Set(requestedIds)];
    const persist = (db: Prisma.TransactionClient) =>
      db.serviceDesk.update({
        where: { id },
        data: {
          ...data,
          ...(agentIds !== undefined && {
            agents: { set: agentIds.map((agentId) => ({ id: agentId })) },
          }),
          ...(organizationIds !== undefined && {
            organizations: {
              set: organizationIds.map((orgId) => ({ id: orgId })),
            },
          }),
          ...(agentGroupIds !== undefined && {
            agentGroups: {
              set: agentGroupIds.map((groupId) => ({ id: groupId })),
            },
          }),
        },
      });
    if (organizationIds !== undefined || data.active !== undefined) {
      const previous = (serviceDesk.organizations ?? [])
        .map((org) => org.id)
        .sort();
      const desired = organizationIds ?? previous;
      await this.prisma.$transaction(async (db) => {
        for (const orgId of [...new Set([...previous, ...desired])].sort())
          await db.$queryRaw(
            Prisma.sql`SELECT id FROM "Organization" WHERE id = ${orgId} FOR UPDATE`,
          );
        // All reciprocal link mutations take Organization then ServiceDesk locks.
        await db.$queryRaw(
          Prisma.sql`SELECT id FROM "ServiceDesk" WHERE id = ${id} FOR UPDATE`,
        );
        const latest = await db.serviceDesk.findUnique({
          where: { id },
          include: { organizations: { select: { id: true } } },
        });
        if (!latest) throw new NotFoundException('Mesa não encontrada');
        // A leitura antes dos locks não detecta uma aba já desatualizada no início do PATCH.
        const currentIds = new Set(latest.organizations.map((org) => org.id));
        const matches = (ids: string[]) =>
          ids.length === currentIds.size &&
          ids.every((orgId) => currentIds.has(orgId));
        if (
          !matches(previous) ||
          (organizationIds !== undefined &&
            (!expectedOrganizationIds ||
              !matches([...new Set(expectedOrganizationIds)])))
        )
          throw new ConflictException(
            'Vínculos alterados simultaneamente; recarregue a mesa',
          );
        await persist(db);
        const removed = previous
          .filter((org) => !desired.includes(org))
          .map((organizationId) => ({
            organizationId,
            serviceDeskId: id,
            linked: false,
            createdBy,
          }));
        const added = desired
          .filter((org) => !previous.includes(org))
          .map((organizationId) => ({
            organizationId,
            serviceDeskId: id,
            linked: true,
            createdBy,
          }));
        if (added.length || removed.length)
          await db.organizationDeskEvent.createMany({
            data: [...removed, ...added],
          });
      });
    } else await persist(this.prisma);

    if (priorities) {
      await Promise.all(
        priorities.map((priority) =>
          this.prisma.serviceDeskPriority.updateMany({
            where: {
              serviceDeskId: id,
              ticketPriority: priority.ticketPriority,
            },
            data: {
              enabled: priority.enabled,
              ...(priority.label !== undefined && { label: priority.label }),
              ...(priority.icon !== undefined && { icon: priority.icon }),
              ...(priority.sortOrder !== undefined && {
                sortOrder: priority.sortOrder,
              }),
            },
          }),
        ),
      );
    }
    if (ticketSections) {
      await Promise.all(
        ticketSections.map((section) =>
          this.prisma.serviceDeskTicketSection.updateMany({
            where: { serviceDeskId: id, key: section.key },
            data: {
              enabled: section.enabled,
              ...(section.sortOrder !== undefined && {
                sortOrder: section.sortOrder,
              }),
            },
          }),
        ),
      );
    }

    return this.findOne(id);
  }

  async remove(id: string) {
    const serviceDesk = await this.prisma.serviceDesk.findUnique({
      where: { id },
    });
    if (!serviceDesk) {
      throw new NotFoundException(`ServiceDesk with ID ${id} not found`);
    }
    return this.prisma.serviceDesk.delete({
      where: { id },
    });
  }

  async getBusinessHours(serviceDeskId: string) {
    const serviceDesk = await this.prisma.serviceDesk.findUnique({
      where: { id: serviceDeskId },
    });
    if (!serviceDesk) {
      throw new NotFoundException(
        `ServiceDesk with ID ${serviceDeskId} not found`,
      );
    }

    const [businessHours, holidays] = await Promise.all([
      this.prisma.businessHour.findMany({ where: { serviceDeskId } }),
      this.prisma.holiday.findMany({ where: { serviceDeskId } }),
    ]);

    return { businessHours, holidays };
  }

  async updateBusinessHours(
    serviceDeskId: string,
    dto: UpdateBusinessHoursDto,
  ) {
    const serviceDesk = await this.prisma.serviceDesk.findUnique({
      where: { id: serviceDeskId },
    });
    if (!serviceDesk) {
      throw new NotFoundException(
        `ServiceDesk with ID ${serviceDeskId} not found`,
      );
    }

    await this.prisma.$transaction([
      this.prisma.businessHour.deleteMany({ where: { serviceDeskId } }),
      this.prisma.holiday.deleteMany({ where: { serviceDeskId } }),
      this.prisma.businessHour.createMany({
        data: dto.businessHours.map((bh) => ({ ...bh, serviceDeskId })),
      }),
      this.prisma.holiday.createMany({
        data: dto.holidays.map((h) => ({
          name: h.name,
          date: new Date(h.date),
          serviceDeskId,
        })),
      }),
    ]);

    return this.getBusinessHours(serviceDeskId);
  }

  importNationalHolidays(year: number) {
    return this.holidaysImportService.fetchNationalHolidays(year);
  }
}
