import {
  BadRequestException,
  ConflictException,
  Injectable,
  ForbiddenException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateContractDto } from './dto/create-contract.dto';
import { UpdateContractDto } from './dto/update-contract.dto';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { TenantHelper } from '../core/security/tenant.helper';
import { ContractType, Prisma } from '@prisma/client';
import { ContractAccess } from './contract-access';
import { ScopeAccess } from '../core/security/scope-access';
import { escapeLikePattern } from '../common/escape-like-pattern';
import {
  CONTRACT_CONDITION_FIELDS,
  CONTRACT_RELATIONS,
  contractLifecycleData,
  contractPersistenceData,
  contractTermData,
  maskContractFinancials,
} from './contract-persistence';
import {
  validateContractApproval,
  validateContractDesks,
  validateContractFields,
} from './contract-validation';

@Injectable()
export class ContractsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ContractAccess,
    @Optional() private readonly scope?: ScopeAccess,
  ) {}

  private async readableWhere(user: CurrentUserPayload) {
    const where = this.scope
      ? await this.scope.contractWhere(user)
      : TenantHelper.getContractWhere(user);
    if (where.id === '00000000-0000-0000-0000-000000000000') {
      throw new ForbiddenException('Acesso negado');
    }
    return where;
  }

  async findAll(user: CurrentUserPayload, search?: string) {
    const where = await this.readableWhere(user);
    const canViewFinancials = await this.access.canViewFinancials(user);
    if (search?.trim()) {
      where.OR = [
        {
          name: {
            contains: escapeLikePattern(search.trim()),
            mode: 'insensitive',
          },
        },
        {
          organization: {
            name: {
              contains: escapeLikePattern(search.trim()),
              mode: 'insensitive',
            },
          },
        },
      ];
    }

    const contracts = await this.prisma.contract.findMany({
      where,
      include: CONTRACT_RELATIONS,
      orderBy: { createdAt: 'desc' },
    });

    return contracts.map((contract) =>
      maskContractFinancials(contract, canViewFinancials),
    );
  }

  async findOne(id: string, user: CurrentUserPayload) {
    const where = await this.readableWhere(user);
    const contract = await this.prisma.contract.findFirst({
      where: { ...where, id },
      include: CONTRACT_RELATIONS,
    });
    if (!contract) throw new NotFoundException('Contrato não encontrado');
    return maskContractFinancials(
      contract,
      await this.access.canViewFinancials(user),
    );
  }

  async create(dto: CreateContractDto, user: CurrentUserPayload) {
    if (!(await this.access.canManageContracts(user)))
      throw new ForbiddenException('Apenas admin pode gerir contratos');
    validateContractFields(dto);
    const data = {
      ...contractPersistenceData(dto),
      organizationId: dto.organizationId,
    };
    const commercial =
      dto.approved ||
      dto.serviceDeskIds !== undefined ||
      ['HOURLY', 'FIXED_PROJECT', 'MONTHLY_HOURS'].includes(dto.type ?? '');
    if (!commercial) return this.prisma.contract.create({ data });
    return this.prisma.$transaction(async (db) => {
      await db.$queryRaw(
        Prisma.sql`SELECT id FROM "Organization" WHERE id = ${dto.organizationId} FOR UPDATE`,
      );
      const ids = dto.serviceDeskIds ?? [];
      await validateContractDesks(db, dto.organizationId, ids);
      await validateContractApproval(db, data, ids);
      const effectiveFrom = new Date(
        dto.conditionsEffectiveAt ?? dto.startsAt ?? new Date(),
      );
      if (
        !Number.isFinite(effectiveFrom.getTime()) ||
        (data.startsAt && effectiveFrom < data.startsAt)
      )
        throw new BadRequestException('Vigência das condições inválida');
      return db.contract.create({
        data: {
          ...data,
          serviceDesks: { connect: ids.map((id) => ({ id })) },
          terms: {
            create: contractTermData(data, ids, effectiveFrom, user.id),
          },
          lifecycleEvents: {
            create: contractLifecycleData(data, effectiveFrom, user.id),
          },
        },
        include: CONTRACT_RELATIONS,
      });
    });
  }

  async update(id: string, dto: UpdateContractDto, user: CurrentUserPayload) {
    if (!(await this.access.canManageContracts(user)))
      throw new ForbiddenException('Apenas admin pode gerir contratos');
    return this.prisma.$transaction(async (db) => {
      const initial = await db.contract.findUnique({ where: { id } });
      if (!initial) throw new NotFoundException('Contrato não encontrado');
      for (const orgId of [
        ...new Set([
          initial.organizationId,
          dto.organizationId ?? initial.organizationId,
        ]),
      ]
        .filter(Boolean)
        .sort()) {
        await db.$queryRaw(
          Prisma.sql`SELECT id FROM "Organization" WHERE id = ${orgId} FOR UPDATE`,
        );
      }
      await db.$queryRaw(
        Prisma.sql`SELECT id FROM "Contract" WHERE id = ${id} FOR UPDATE`,
      );
      const current = await db.contract.findUnique({
        where: { id },
        include: CONTRACT_RELATIONS,
      });
      if (!current) throw new NotFoundException('Contrato não encontrado');
      if (current.organizationId !== initial.organizationId)
        throw new ConflictException(
          'Contrato alterado simultaneamente; recarregue',
        );
      validateContractFields({ ...current, ...dto });
      const moving =
        dto.organizationId !== undefined &&
        dto.organizationId !== current.organizationId;
      if (
        (moving || (dto.type !== undefined && dto.type !== current.type)) &&
        current.terms?.some((term) => term.approved)
      ) {
        throw new ConflictException(
          'Contrato comercial aprovado preserva empresa e modalidade; crie outro contrato para essa mudança',
        );
      }
      if (
        (moving || (dto.type !== undefined && dto.type !== current.type)) &&
        (await db.worklog.count({ where: { contractId: id } }))
      )
        throw new ConflictException(
          'Contrato com apontamentos não pode mudar de organização ou modalidade',
        );
      const merged = { ...current, ...contractPersistenceData(dto) };
      const ids =
        dto.serviceDeskIds ??
        current.serviceDesks?.map((desk) => desk.id) ??
        [];
      const commercial =
        merged.approved ||
        current.terms?.length ||
        dto.serviceDeskIds !== undefined;
      if (commercial) {
        if (dto.serviceDeskIds !== undefined || moving)
          await validateContractDesks(db, merged.organizationId, ids);
        await validateContractApproval(db, merged, ids);
      }
      const lifecycleChanged =
        (dto.approved !== undefined && dto.approved !== current.approved) ||
        (dto.active !== undefined && dto.active !== current.active) ||
        (dto.startsAt !== undefined &&
          (dto.startsAt === null ? null : new Date(dto.startsAt).getTime()) !==
            current.startsAt?.getTime()) ||
        (dto.endsAt !== undefined &&
          (dto.endsAt === null ? null : new Date(dto.endsAt).getTime()) !==
            (current.endsAt?.getTime() ?? null));
      const changed =
        CONTRACT_CONDITION_FIELDS.some(
          (field) => dto[field] !== undefined && dto[field] !== current[field],
        ) ||
        (dto.serviceDeskIds !== undefined &&
          JSON.stringify([...ids].sort()) !==
            JSON.stringify(
              (current.serviceDesks ?? []).map((desk) => desk.id).sort(),
            ));
      let term: Prisma.ContractTermCreateWithoutContractInput | undefined;
      if (commercial && (changed || !current.terms?.length)) {
        const effectiveFrom = new Date(dto.conditionsEffectiveAt ?? new Date());
        if (
          !Number.isFinite(effectiveFrom.getTime()) ||
          (merged.startsAt && effectiveFrom < merged.startsAt)
        )
          throw new BadRequestException('Vigência das condições inválida');
        const latestTerm = current.terms?.at(-1);
        const latestWorklog = await db.worklog.findFirst({
          where: { contractId: id },
          orderBy: { endTime: 'desc' },
          select: { endTime: true },
        });
        if (
          (latestTerm && effectiveFrom <= latestTerm.effectiveFrom) ||
          (latestWorklog && effectiveFrom <= latestWorklog.endTime)
        )
          throw new ConflictException(
            'Nova condição deve ser posterior ao histórico de condições e ao último esforço registrado',
          );
        term = contractTermData(merged, ids, effectiveFrom, user.id);
      }
      try {
        return await db.contract.update({
          where: moving ? { id, worklogs: { none: {} } } : { id },
          data: {
            ...contractPersistenceData(dto),
            ...(dto.serviceDeskIds !== undefined
              ? { serviceDesks: { set: ids.map((id) => ({ id })) } }
              : {}),
            ...(term ? { terms: { create: term } } : {}),
            ...(commercial &&
            (lifecycleChanged || !current.lifecycleEvents?.length)
              ? {
                  lifecycleEvents: {
                    create: contractLifecycleData(merged, new Date(), user.id),
                  },
                }
              : {}),
          },
          ...(commercial ? { include: CONTRACT_RELATIONS } : {}),
        });
      } catch (error) {
        if ((error as { code?: string }).code === 'P2025')
          throw moving
            ? new ConflictException(
                'Contrato com apontamentos não pode mudar de organização',
              )
            : new NotFoundException('Contrato não encontrado');
        throw error;
      }
    });
  }

  async preflight(user: CurrentUserPayload) {
    if (!(await this.access.canManageContracts(user)))
      throw new ForbiddenException('Apenas admin pode regularizar contratos');
    const rows = await this.prisma.contract.findMany({
      include: {
        ...CONTRACT_RELATIONS,
        organization: { include: { serviceDesks: { select: { id: true } } } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((contract) => ({
      id: contract.id,
      name: contract.name,
      organizationId: contract.organizationId,
      type: contract.type,
      approved: contract.approved,
      issues: [
        ...(!contract.approved ? ['NOT_APPROVED'] : []),
        ...(!contract.startsAt ? ['MISSING_START'] : []),
        ...(!contract.serviceDesks.length ? ['MISSING_DESKS'] : []),
        ...(['FIXED_COVERAGE', 'HOURS_LIMIT'].includes(contract.type)
          ? ['LEGACY_TYPE']
          : []),
        ...(contract.serviceDesks.some(
          (desk) =>
            !contract.organization.serviceDesks.some(
              (link) => link.id === desk.id,
            ),
        )
          ? ['DESK_NOT_LINKED_TO_ORGANIZATION']
          : []),
        ...(contract.type === ContractType.HOURLY &&
        contract.hourlyRateCents == null
          ? ['MISSING_HOURLY_RATE']
          : []),
        ...(contract.type === ContractType.MONTHLY_HOURS &&
        [
          contract.monthlyFeeCents,
          contract.includedMinutes,
          contract.excessHourlyRateCents,
        ].some((value) => value == null)
          ? ['INCOMPLETE_MONTHLY_CONDITIONS']
          : []),
        ...(contract.type === ContractType.FIXED_PROJECT &&
        (contract.fixedPriceCents == null ||
          contract.estimatedMinutes == null ||
          !contract.scope?.trim())
          ? ['INCOMPLETE_PROJECT_CONDITIONS']
          : []),
      ],
    }));
  }

  async remove(id: string, user: CurrentUserPayload) {
    if (!(await this.access.canManageContracts(user)))
      throw new ForbiddenException('Restricted');
    try {
      return await this.prisma.contract.delete({ where: { id } });
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'P2003')
        throw new ConflictException(
          'Contrato com apontamentos não pode ser excluído; desative-o para preservar o histórico',
        );
      if (code === 'P2025')
        throw new NotFoundException('Contrato não encontrado');
      throw error;
    }
  }
}
