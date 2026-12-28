import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import {
  worklogCan,
  WorklogOperationContext,
  worklogTicketWhere,
} from './worklog-operation-context';

export interface StoredWorklogFile {
  filename: string;
  originalName: string;
  mimeType: string;
  fileUrl: string;
}

/** O que a tela precisa para listar e abrir o anexo; o nome em disco fica no servidor. */
export const WORKLOG_ATTACHMENTS_SELECT = {
  select: { id: true, originalName: true, mimeType: true, fileUrl: true },
  orderBy: { createdAt: 'asc' },
} as const;

/** Anexa ao apontamento do próprio técnico, ou ao de outro para quem lança em nome dele (#732). */
export async function addWorklogAttachment(
  ctx: WorklogOperationContext,
  ticketId: string,
  worklogId: string,
  file: StoredWorklogFile,
  currentUser: CurrentUserPayload,
) {
  const worklog = await ctx.prisma.worklog.findFirst({
    where: {
      id: worklogId,
      ticketId,
      voidedAt: null,
      ticket: { AND: [await worklogTicketWhere(ctx, currentUser)] },
    },
    select: { authorId: true },
  });
  if (!worklog)
    throw new NotFoundException('Apontamento não encontrado no chamado');
  if (
    !(await worklogCan(ctx, 'OPERATE', currentUser)) ||
    (worklog.authorId !== currentUser.id &&
      !(await worklogCan(ctx, 'ON_BEHALF', currentUser)))
  )
    throw new ForbiddenException(
      'Você não tem permissão para anexar a este apontamento',
    );
  return ctx.prisma.ticketAttachment.create({
    data: { ...file, ticketId, worklogId, uploaderId: currentUser.id },
    select: WORKLOG_ATTACHMENTS_SELECT.select,
  });
}
