import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { TicketsService } from './tickets.service';
import { AttachmentsService } from './attachments.service';
import {
  storedFileColumns,
  TICKET_ATTACHMENT_UPLOAD,
} from './ticket-attachment-upload';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUserPayload } from './decorators/current-user.decorator';

interface AuthenticatedRequest {
  user: CurrentUserPayload;
}

@Controller('tickets/:ticketId/attachments')
@UseGuards(JwtAuthGuard)
export class AttachmentsController {
  constructor(
    private readonly attachmentsService: AttachmentsService,
    private readonly ticketsService: TicketsService,
  ) {}

  @Post()
  @UseInterceptors(FileInterceptor('file', TICKET_ATTACHMENT_UPLOAD))
  async upload(
    @Param('ticketId') ticketId: string,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: AuthenticatedRequest,
  ) {
    if (!file) {
      throw new BadRequestException('Nenhum arquivo enviado');
    }
    // Ensure the ticket exists and the user can access it
    await this.ticketsService.findOne(ticketId, req.user);

    return this.attachmentsService.create({
      ticketId,
      uploaderId: req.user.id,
      ...storedFileColumns(file),
    });
  }

  @Get()
  async findAll(
    @Param('ticketId') ticketId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    await this.ticketsService.findOne(ticketId, req.user);
    return this.attachmentsService.findAllByTicket(ticketId);
  }

  @Delete(':attachmentId')
  async remove(
    @Param('ticketId') ticketId: string,
    @Param('attachmentId') attachmentId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    await this.ticketsService.findOne(ticketId, req.user);
    return this.attachmentsService.remove(attachmentId, req.user);
  }
}
