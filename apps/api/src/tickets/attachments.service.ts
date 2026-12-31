import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { unlink } from 'fs/promises';
import { join } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { MaskAccess } from '../comments/mask-access';
import { AttachmentAccess } from './attachment-access';

interface CreateAttachmentInput {
  ticketId: string;
  uploaderId: string;
  filename: string;
  originalName: string;
  mimeType: string;
  fileUrl: string;
}

@Injectable()
export class AttachmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AttachmentAccess,
    private readonly masks: MaskAccess,
  ) {}

  create(input: CreateAttachmentInput) {
    return this.prisma.ticketAttachment.create({ data: input });
  }

  async findAllByTicket(ticketId: string, user: CurrentUserPayload) {
    const [seesWorklogOnly, seesInternal, seesNames] = await Promise.all([
      this.access.canSeeWorklogOnlyAttachments(user),
      this.masks.canReadInternalAttachments(user),
      this.masks.canViewTeamMemberNames(user),
    ]);
    const attachments = await this.prisma.ticketAttachment.findMany({
      where: {
        ticketId,
        // A aba Geral não pode contornar o filtro das notas na Comunicação.
        ...(seesInternal
          ? {}
          : {
              AND: [
                {
                  OR: [{ commentId: null }, { comment: { isInternal: false } }],
                },
              ],
            }),
        ...(seesWorklogOnly
          ? {}
          : { OR: [{ worklogId: null }, { commentId: { not: null } }] }),
      },
      orderBy: { createdAt: 'desc' },
      include: { uploader: { select: { id: true, name: true, email: true } } },
    });
    if (seesNames) return attachments;
    return attachments.map((file) =>
      file.commentId && file.uploaderId !== user.id
        ? { ...file, uploader: { id: file.uploader.id } }
        : file,
    );
  }

  async remove(attachmentId: string, user: CurrentUserPayload) {
    const attachment = await this.prisma.ticketAttachment.findUnique({
      where: { id: attachmentId },
    });
    if (!attachment) {
      throw new NotFoundException('Anexo não encontrado');
    }
    const isOwner = attachment.uploaderId === user.id;
    const isPrivileged = !isOwner && (await this.access.canRemoveAny(user));
    if (!isOwner && !isPrivileged) {
      throw new ForbiddenException(
        'Você não tem permissão para remover este anexo',
      );
    }

    await this.prisma.ticketAttachment.delete({ where: { id: attachmentId } });

    try {
      await unlink(join(process.cwd(), 'uploads', attachment.filename));
    } catch {
      // file might already be gone from disk; ignore
    }

    return { success: true };
  }
}
