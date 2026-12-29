import { Injectable } from '@nestjs/common';
import { ScopeAccess } from '../core/security/scope-access';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { DeskAccess } from '../service-desks/desk-access';

@Injectable()
export class TechnicalRemindersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly notifications: NotificationsService,
    private readonly scope: ScopeAccess,
    private readonly desks: DeskAccess,
  ) {}
  async run(now = new Date()) {
    return 0;
  }
}
