import { Injectable, Optional } from '@nestjs/common';
import { BillingFilterDto } from './dto/billing-filter.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import {
  WorkloadReportItemDto,
  BillingReportItemDto,
  DashboardSummaryDto,
  ResponseTimeComparisonDto,
} from './dto/report.dto';
import { PermissionsService } from '../permissions/permissions.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { ScopeAccess } from '../core/security/scope-access';
import { ReportOperationContext } from './report-operation-context';
import { getWorkloadReport } from './report-workload';
import { getBillingReport } from './report-billing';
import { getResponseTimeComparison } from './report-response-time';
import { getDashboardSummary } from './report-dashboard-summary';

/**
 * Fachada dos relatórios. As regras ficam nos arquivos `report-*.ts` (#627): contexto, acesso,
 * carga, faturamento, tempo de resposta e dashboard. Aqui ficam a injeção e a assinatura pública
 * que controllers e specs usam.
 */
@Injectable()
export class ReportsService {
  private readonly operations: ReportOperationContext;
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
    private readonly flags: FeatureFlagsService,
    // Fica como propriedade porque scope-injection.rbac-2e1.spec.ts confere `service['scope']`.
    @Optional() private readonly scope?: ScopeAccess,
  ) {
    this.operations = {
      prisma: this.prisma,
      permissions: this.permissions,
      flags: this.flags,
      scope: this.scope,
    };
  }

  getWorkload(
    user: CurrentUserPayload,
    targetAgentId?: string,
  ): Promise<WorkloadReportItemDto[]> {
    return getWorkloadReport(this.operations, user, targetAgentId);
  }

  // Sem valor padrão aqui: o padrão (`{}`) fica só na função, para não duplicar o ramo.
  getBilling(
    user: CurrentUserPayload,
    filters?: BillingFilterDto,
  ): Promise<BillingReportItemDto[]> {
    return getBillingReport(this.operations, user, filters);
  }

  // Sem valor padrão aqui: o padrão (`new Date()`) fica só na função, para não duplicar o ramo.
  getResponseTimeComparison(
    user: CurrentUserPayload,
    referenceDate?: Date,
  ): Promise<ResponseTimeComparisonDto> {
    return getResponseTimeComparison(this.operations, user, referenceDate);
  }

  getSummary(user: CurrentUserPayload): Promise<DashboardSummaryDto> {
    return getDashboardSummary(this.operations, user);
  }
}
