import { AgendaAccess } from '../agenda/agenda-access';
import { CommercialCreationAccess } from './commercial-creation-access';
import { RepositoryConfirmationController } from './repository-confirmation.controller';
import { RepositoryConfirmationService } from './repository-confirmation.service';
import { RepositoryReservationService } from './repository-reservation.service';
import { RepositoryCreationController } from './repository-creation.controller';
import { RepositoryPreviewService } from './repository-preview.service';
import { RepositoryCreationAccess } from './repository-creation-access';
import { GithubDestinations } from './github-destinations';
import { ConfigModule } from '@nestjs/config';
import { Module } from '@nestjs/common';
import { TicketAcceptanceController } from './ticket-acceptance.controller';
import { TicketAcceptanceService } from './ticket-acceptance.service';
import { TicketGithubLinksController } from './ticket-github-links.controller';
import { TicketGithubLinksService } from './ticket-github-links.service';
import {
  TechnicalDeliveriesController,
  DevelopmentTypesController,
} from './technical-deliveries.controller';
import { TechnicalDeliveriesService } from './technical-deliveries.service';
import { DevelopmentTypesService } from './development-types.service';
import { TicketGithubIssuesController } from './ticket-github-issues.controller';
import { TicketGithubIssuesService } from './ticket-github-issues.service';
import { GithubIssuePublisher } from './github-issue-publisher';
import { TicketsService } from './tickets.service';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { TicketsController } from './tickets.controller';
import { CsatController } from './csat.controller';
import { CsatService } from './csat.service';
import { PublicCsatController } from './public-csat.controller';
import { PublicCsatService } from './public-csat.service';
import { AttachmentsController } from './attachments.controller';
import { AttachmentsService } from './attachments.service';
import { PrismaModule } from '../prisma/prisma.module';
import { FeatureFlagsModule } from '../feature-flags/feature-flags.module';
import { AttachmentAccess } from './attachment-access';
import { TicketTransitionAccess } from './ticket-transition-access';
import { PermissionsModule } from '../permissions/permissions.module';
import { CommentsModule } from '../comments/comments.module';
import { DeskAccess } from '../service-desks/desk-access';
import { ScopeAccess } from '../core/security/scope-access';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    PermissionsModule,
    FeatureFlagsModule,
    CommentsModule,
    EventEmitterModule.forRoot(),
  ],
  controllers: [
    TicketsController,
    TechnicalDeliveriesController,
    RepositoryCreationController,
    RepositoryConfirmationController,
    DevelopmentTypesController,
    TicketGithubLinksController,
    TicketGithubIssuesController,
    TicketAcceptanceController,
    CsatController,
    PublicCsatController,
    AttachmentsController,
  ],
  providers: [
    AgendaAccess,
    CommercialCreationAccess,
    TicketsService,
    TechnicalDeliveriesService,
    GithubDestinations,
    RepositoryCreationAccess,
    RepositoryPreviewService,
    RepositoryReservationService,
    RepositoryConfirmationService,
    DevelopmentTypesService,
    TicketGithubLinksService,
    TicketGithubIssuesService,
    GithubIssuePublisher,
    TicketAcceptanceService,
    CsatService,
    PublicCsatService,
    AttachmentsService,
    AttachmentAccess,
    TicketTransitionAccess,
    DeskAccess,
    ScopeAccess,
  ],
  exports: [TicketsService],
})
export class TicketsModule {}
