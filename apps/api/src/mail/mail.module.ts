import { Module } from '@nestjs/common';
import { MaskAccess } from '../comments/mask-access';
import { PermissionsModule } from '../permissions/permissions.module';
import { PrismaModule } from '../prisma/prisma.module';
import { MailService } from './mail.service';
import { ImapService } from './imap.service';
import { TicketEventsListener } from './listeners/ticket-events.listener';

@Module({
  imports: [PrismaModule, PermissionsModule],
  providers: [MaskAccess, MailService, ImapService, TicketEventsListener],
  exports: [MailService],
})
export class MailModule {}
