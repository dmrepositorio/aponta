import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { MaskAccess } from './mask-access';
import { CommentsService } from './comments.service';
import { CreateCommentDto } from './dto/create-comment.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';

interface AuthenticatedRequest {
  user: CurrentUserPayload;
}

/**
 * Comment timeline endpoints, nested under the ticket resource.
 * Escrita e acesso interno mantêm a permissão de comunicação (DMTE-84).
 */
@Controller('tickets')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission('VIEW_ADD_INTERNAL_COMMUNICATION')
export class CommentsController {
  constructor(
    private readonly commentsService: CommentsService,
    private readonly maskAccess: MaskAccess,
  ) {}

  @Post(':ticketId/comments')
  create(
    @Param('ticketId') ticketId: string,
    @Body() createCommentDto: CreateCommentDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.commentsService.create(ticketId, createCommentDto, req.user);
  }

  @Get(':ticketId/comments')
  @RequirePermission('VIEW_ADD_INTERNAL_COMMUNICATION', 'VIEW_OWN_TICKETS')
  async findByTicket(
    @Param('ticketId') ticketId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    // O guard aceita qualquer chave da lista. Para a alternativa pública exigimos
    // também o portal, e o serviço valida o escopo e o solicitante.
    const mode = await this.maskAccess.communicationReadMode(req.user);
    if (!mode) throw new ForbiddenException();
    if (mode === 'requester')
      return this.commentsService.findByTicket(ticketId, req.user, mode);
    return this.commentsService.findByTicket(ticketId, req.user);
  }
}
