// Issue 732: vincula ao apontamento (e à resposta gerada por ele) os anexos que o formulário
// já enviou ao chamado. Só vale anexo do próprio chamado, enviado por quem aponta e ainda solto.
import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

export async function linkWorklogAttachments(
  database: Prisma.TransactionClient,
  input: {
    ids: string[] | undefined;
    ticketId: string;
    uploaderId: string;
    worklogId: string;
    commentId?: string;
  },
): Promise<void> {
  const ids = [...new Set(input.ids ?? [])];
  if (ids.length === 0) return;
  const free = await database.ticketAttachment.findMany({
    where: {
      id: { in: ids },
      ticketId: input.ticketId,
      uploaderId: input.uploaderId,
      worklogId: null,
      commentId: null,
    },
    select: { id: true },
  });
  if (free.length !== ids.length) {
    throw new BadRequestException(
      'Anexo inválido: envie os arquivos pelo formulário do apontamento.',
    );
  }
  await database.ticketAttachment.updateMany({
    where: { id: { in: ids } },
    data: {
      worklogId: input.worklogId,
      ...(input.commentId ? { commentId: input.commentId } : {}),
    },
  });
}
