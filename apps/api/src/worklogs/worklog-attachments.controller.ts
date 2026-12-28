import {
  BadRequestException,
  Controller,
  Param,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { JwtOrTokenAuthGuard } from '../auth/guards/jwt-or-token-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import {
  storedFileColumns,
  TICKET_ATTACHMENT_UPLOAD,
} from '../tickets/ticket-attachment-upload';
import { WorklogsService } from './worklogs.service';

/**
 * Anexos do apontamento (#732). O arquivo sobe depois de o apontamento existir, um por requisição,
 * como na abertura do chamado: uma falha de upload não desfaz horas já lançadas.
 */
@ApiTags('Worklogs')
@ApiBearerAuth()
@Controller('tickets/:ticketId/worklogs/:worklogId/attachments')
@UseGuards(JwtOrTokenAuthGuard, PermissionsGuard)
@RequirePermission('CREATE_EDIT_WORKLOGS')
export class WorklogAttachmentsController {
  constructor(private readonly worklogsService: WorklogsService) {}

  @Post()
  @ApiOperation({ summary: 'Anexar um arquivo ao apontamento' })
  @UseInterceptors(FileInterceptor('file', TICKET_ATTACHMENT_UPLOAD))
  upload(
    @Param('ticketId') ticketId: string,
    @Param('worklogId') worklogId: string,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: { user: CurrentUserPayload },
  ) {
    if (!file) throw new BadRequestException('Nenhum arquivo enviado');
    return this.worklogsService.addAttachment(
      ticketId,
      worklogId,
      storedFileColumns(file),
      req.user,
    );
  }
}
