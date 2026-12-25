import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { Prisma } from '@prisma/client';
import {
  checkOrganizationDeletion,
  DeletionActor,
  OrganizationDeletionCheck,
} from './organization-deletion';
import { CreateOrganizationAddressDto } from './dto/create-organization-address.dto';
import { CreateOrganizationContactDto } from './dto/create-organization-contact.dto';

// DMTE-554: cnpj e cpf são @unique; sem isto a violação chega ao usuário como 500 sem mensagem.
function rethrowDuplicateDocument(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  ) {
    // Com o adapter-pg o campo vem em driverAdapterError.cause.constraint (index ou fields), sem `target`.
    const constraint = (
      error.meta?.driverAdapterError as
        | { cause?: { constraint?: { index?: string; fields?: string[] } } }
        | undefined
    )?.cause?.constraint;
    const target = [error.meta?.target, constraint?.index, constraint?.fields]
      .flat()
      .join(',');
    if (target.includes('acronym'))
      throw new ConflictException('Já existe um cliente com este acrônimo.');
    const field = ['cnpj', 'cpf'].find((name) => target.includes(name));
    if (field)
      throw new ConflictException(
        `Já existe um cliente com este ${field.toUpperCase()}.`,
      );
  }
  throw error;
}

const formatCnpj = (digits: string) =>
  digits.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');

@Injectable()
export class OrganizationsService {
  private readonly logger = new Logger(OrganizationsService.name);

  constructor(private prisma: PrismaService) {}

  // DMTE-559: o índice único só barra o texto idêntico; cadastros antigos podem ter o CNPJ pontuado.
  private async assertCnpjFree(cnpj: string | undefined, ownId?: string) {
    if (!cnpj) return;
    const other = await this.prisma.organization.findFirst({
      where: {
        cnpj: { in: [cnpj, formatCnpj(cnpj)] },
        ...(ownId && { id: { not: ownId } }),
      },
      select: { id: true },
    });
    if (other)
      throw new ConflictException('Já existe um cliente com este CNPJ.');
  }

  async create(createOrganizationDto: CreateOrganizationDto) {
    await this.assertCnpjFree(createOrganizationDto.cnpj);
    const organization = await this.prisma.organization
      .create({ data: createOrganizationDto })
      .catch(rethrowDuplicateDocument);

    // Tiflux-parity (DMTE-88, Stage 2): um Article PRIVATE com
    // autoShareWithNewOrganizations=true deve ficar imediatamente visível
    // para qualquer cliente recém-criado, sem precisar de compartilhamento
    // manual.
    const autoShareArticles = await this.prisma.article.findMany({
      where: { autoShareWithNewOrganizations: true },
      select: { id: true },
    });

    if (autoShareArticles.length > 0) {
      await this.prisma.organization.update({
        where: { id: organization.id },
        data: {
          articlesSharedWith: {
            connect: autoShareArticles.map((article) => ({ id: article.id })),
          },
        },
      });
    }

    return organization;
  }

  async findAll(active?: boolean) {
    return this.prisma.organization.findMany({
      where: active === undefined ? undefined : { active },
      include: {
        _count: { select: { users: true } },
        agentGroups: { select: { id: true, name: true, active: true } },
      },
    });
  }

  async findOne(id: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        users: { select: { id: true, name: true, email: true, role: true } },
        addresses: true,
        contacts: true,
        serviceDesks: { select: { id: true, name: true } },
        agentGroups: {
          include: {
            members: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });
    if (!org) {
      throw new NotFoundException(`Organization with ID ${id} not found`);
    }
    return org;
  }

  async update(id: string, updateOrganizationDto: UpdateOrganizationDto) {
    await this.findOne(id); // Check exists
    await this.assertCnpjFree(updateOrganizationDto.cnpj, id);
    return this.prisma.organization
      .update({ where: { id }, data: updateOrganizationDto })
      .catch(rethrowDuplicateDocument);
  }

  /** DMTE-560: para cada cliente, o que impede a exclusão e o que sairia junto. */
  async deletionCheck(
    ids: string[],
    canDeleteTickets: boolean,
    user?: DeletionActor,
  ): Promise<OrganizationDeletionCheck[]> {
    return Promise.all(
      [...new Set(ids)].map((id) =>
        checkOrganizationDeletion(this.prisma, id, canDeleteTickets, user),
      ),
    );
  }

  /** DMTE-560: exclusão definitiva (substitui o "só inativa" da DMTE-481); a checagem é refeita sob trava de linha. */
  async remove(id: string, canDeleteTickets: boolean, actor: DeletionActor) {
    try {
      await this.prisma.$transaction(
        async (db) => {
          await db.$queryRaw(
            Prisma.sql`SELECT id FROM "Organization" WHERE id = ${id} FOR UPDATE`,
          );
          const check = await checkOrganizationDeletion(
            db,
            id,
            canDeleteTickets,
            actor,
          );
          if (!check.canDelete) {
            throw new ConflictException({
              message: `Não é possível excluir o cliente ${check.name}: há vínculos que impedem a exclusão.`,
              blockers: check.blockers,
            });
          }
          await db.organizationDeskEvent.deleteMany({
            where: { organizationId: id },
          });
          await db.organization.delete({ where: { id } });
        },
        { timeout: 30000 },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'Não é possível excluir o cliente: surgiu um vínculo novo durante a exclusão. Tente de novo.',
        );
      }
      throw error;
    }
    this.logger.log(`Cliente ${id} excluído por ${actor.id}`);
    return { id };
  }

  async addAddress(organizationId: string, dto: CreateOrganizationAddressDto) {
    await this.findOne(organizationId);
    return this.prisma.organizationAddress.create({
      data: { ...dto, organizationId },
    });
  }

  async removeAddress(organizationId: string, addressId: string) {
    await this.findOne(organizationId);
    const address = await this.prisma.organizationAddress.findUnique({
      where: { id: addressId },
    });
    if (!address || address.organizationId !== organizationId) {
      throw new NotFoundException(`Address with ID ${addressId} not found`);
    }
    return this.prisma.organizationAddress.delete({ where: { id: addressId } });
  }

  async addContact(organizationId: string, dto: CreateOrganizationContactDto) {
    await this.findOne(organizationId);
    return this.prisma.organizationContact.create({
      data: { ...dto, organizationId },
    });
  }

  async removeContact(organizationId: string, contactId: string) {
    await this.findOne(organizationId);
    const contact = await this.prisma.organizationContact.findUnique({
      where: { id: contactId },
    });
    if (!contact || contact.organizationId !== organizationId) {
      throw new NotFoundException(`Contact with ID ${contactId} not found`);
    }
    return this.prisma.organizationContact.delete({ where: { id: contactId } });
  }

  /** Tiflux-parity (#57): aba "Relacionamentos" — vincular/desvincular uma Mesa a este cliente (N:N). */
  async linkServiceDesk(
    organizationId: string,
    serviceDeskId: string,
    createdBy?: string,
  ) {
    await this.prisma.$transaction(async (db) => {
      await db.$queryRaw(
        Prisma.sql`SELECT id FROM "Organization" WHERE id = ${organizationId} FOR UPDATE`,
      );
      await db.$queryRaw(
        Prisma.sql`SELECT id FROM "ServiceDesk" WHERE id = ${serviceDeskId} FOR UPDATE`,
      );
      const organization = await db.organization.findUnique({
        where: { id: organizationId },
      });
      if (!organization)
        throw new NotFoundException('Organização não encontrada');
      const desk = await db.serviceDesk.findUnique({
        where: { id: serviceDeskId },
      });
      if (!desk) {
        throw new NotFoundException(
          `ServiceDesk with ID ${serviceDeskId} not found`,
        );
      }
      await db.organization.update({
        where: { id: organizationId },
        data: { serviceDesks: { connect: { id: serviceDeskId } } },
      });
      await db.organizationDeskEvent.create({
        data: { organizationId, serviceDeskId, linked: true, createdBy },
      });
    });
    return this.findOne(organizationId);
  }

  async unlinkServiceDesk(
    organizationId: string,
    serviceDeskId: string,
    createdBy?: string,
  ) {
    await this.prisma.$transaction(async (db) => {
      await db.$queryRaw(
        Prisma.sql`SELECT id FROM "Organization" WHERE id = ${organizationId} FOR UPDATE`,
      );
      await db.$queryRaw(
        Prisma.sql`SELECT id FROM "ServiceDesk" WHERE id = ${serviceDeskId} FOR UPDATE`,
      );
      const organization = await db.organization.findUnique({
        where: { id: organizationId },
      });
      if (!organization)
        throw new NotFoundException('Organização não encontrada');
      await db.organization.update({
        where: { id: organizationId },
        data: { serviceDesks: { disconnect: { id: serviceDeskId } } },
      });
      await db.organizationDeskEvent.create({
        data: { organizationId, serviceDeskId, linked: false, createdBy },
      });
    });
    return this.findOne(organizationId);
  }

  /** Tiflux-parity (#57): CRUD de Grupos de Atendentes — entidade por cliente. */
  async createAgentGroup(
    organizationId: string,
    dto: { name: string; memberIds?: string[] },
  ) {
    await this.findOne(organizationId);
    return this.prisma.agentGroup.create({
      data: {
        name: dto.name,
        organizationId,
        ...(dto.memberIds && {
          members: { connect: dto.memberIds.map((id) => ({ id })) },
        }),
      },
      include: { members: { select: { id: true, name: true, email: true } } },
    });
  }

  async updateAgentGroup(
    organizationId: string,
    agentGroupId: string,
    dto: { name?: string; memberIds?: string[]; active?: boolean },
  ) {
    const group = await this.prisma.agentGroup.findUnique({
      where: { id: agentGroupId },
    });
    if (!group || group.organizationId !== organizationId) {
      throw new NotFoundException(
        `AgentGroup with ID ${agentGroupId} not found`,
      );
    }
    const { memberIds, ...groupChanges } = dto;
    return this.prisma.agentGroup.update({
      where: { id: agentGroupId },
      data: {
        ...groupChanges,
        ...(memberIds !== undefined && {
          members: { set: memberIds.map((id) => ({ id })) },
        }),
      },
      include: { members: { select: { id: true, name: true, email: true } } },
    });
  }

  async removeAgentGroup(organizationId: string, agentGroupId: string) {
    const group = await this.prisma.agentGroup.findUnique({
      where: { id: agentGroupId },
    });
    if (!group || group.organizationId !== organizationId) {
      throw new NotFoundException(
        `AgentGroup with ID ${agentGroupId} not found`,
      );
    }
    return this.prisma.agentGroup.delete({ where: { id: agentGroupId } });
  }
}
