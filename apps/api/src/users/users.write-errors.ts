import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

export const UNIQUE_CONSTRAINT_VIOLATION = 'P2002';
const RECORD_NOT_FOUND = 'P2025';
const FOREIGN_KEY_VIOLATION = 'P2003';
export const EMAIL_IN_USE = 'E-mail já cadastrado';
export const USER_NOT_FOUND = 'Usuário não encontrado';

// Corrida entre dois cadastros com o mesmo e-mail e chave estrangeira inexistente viram erro de cliente, não 500.
export async function writeUnique<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === UNIQUE_CONSTRAINT_VIOLATION)
        throw new ConflictException(EMAIL_IN_USE);
      if (error.code === FOREIGN_KEY_VIOLATION)
        throw new BadRequestException(
          'Cliente ou grupo de atendentes inexistente',
        );
      if (error.code === RECORD_NOT_FOUND)
        throw new NotFoundException(USER_NOT_FOUND);
    }
    throw error;
  }
}
