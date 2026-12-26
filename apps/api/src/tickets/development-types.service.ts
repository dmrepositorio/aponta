import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { repositorySegment } from './technical-repository';

const developmentType = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[^\x00-\x1f]+$/),
  prefix: repositorySegment,
  templateRepository: z
    .string()
    .trim()
    .max(100)
    .regex(/^[a-z0-9][a-z0-9._-]*$/i)
    .refine((name) => !name.toLowerCase().endsWith('.git'))
    .nullish(),
  aliases: z.array(repositorySegment).max(20),
  active: z.boolean(),
});
const patch = developmentType.partial();
type Prefixes = Pick<z.infer<typeof developmentType>, 'prefix' | 'aliases'>;

function overlaps(left: string, right: string) {
  return (
    left === right ||
    left.startsWith(right + '-') ||
    right.startsWith(left + '-')
  );
}

function validatePrefixes(input: Prefixes, otherTypes: Prefixes[]) {
  const names = [input.prefix, ...input.aliases];
  if (new Set(names).size !== names.length)
    throw new BadRequestException('Prefixo ou alias repetido.');
  const occupied = otherTypes.flatMap((type) => [type.prefix, ...type.aliases]);
  if (
    names.some((name) => occupied.some((existing) => overlaps(existing, name)))
  )
    throw new ConflictException(
      'O prefixo ou alias conflita com outro tipo de desenvolvimento.',
    );
}

@Injectable()
export class DevelopmentTypesService {
  constructor(private readonly prisma: PrismaService) {}

  async save(user: CurrentUserPayload, input: unknown, id?: string) {
    if (user.role !== 'ADMIN') throw new ForbiddenException();
    const changes = patch.safeParse(input);
    if (!changes.success || !Object.keys(changes.data).length)
      throw new BadRequestException(
        'Confira os campos do tipo de desenvolvimento.',
      );
    return this.prisma.$transaction(async (tx) => {
      // Também os aliases e os tipos inativos reservam nomes. Serializar as
      // alterações evita que dois cadastros concorrentes aprovem o mesmo alias.
      await tx.$executeRaw`LOCK TABLE "DevelopmentType" IN SHARE ROW EXCLUSIVE MODE`;
      const types = await tx.developmentType.findMany();
      const current = types.find((type) => type.id === id);
      if (id && !current) throw new NotFoundException();
      const parsed = developmentType.safeParse({
        aliases: [],
        active: true,
        ...(current && {
          name: current.name,
          templateRepository: current.templateRepository,
          prefix: current.prefix,
          aliases: current.aliases,
          active: current.active,
        }),
        ...changes.data,
      });
      if (!parsed.success)
        throw new BadRequestException('Informe nome e prefixo.');
      validatePrefixes(
        parsed.data,
        types.filter((type) => type.id !== id),
      );
      return id
        ? tx.developmentType.update({ where: { id }, data: parsed.data })
        : tx.developmentType.create({ data: parsed.data });
    });
  }
}
