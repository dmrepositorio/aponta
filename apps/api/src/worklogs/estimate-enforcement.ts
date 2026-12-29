import { BadRequestException } from '@nestjs/common';
import type { WorklogOperationContext } from './worklog-operation-context';

export async function requireTechnicalEstimate(
  ctx: WorklogOperationContext,
  ticketId: string,
) {
  if (!ctx.flags.isEnabled('technical-estimates')) return;
  const estimate = await ctx.prisma.technicalEstimate.findUnique({
    where: { ticketId },
    select: { minutes: true },
  });
  if (!estimate || estimate.minutes <= 0)
    throw new BadRequestException(
      'O responsável precisa informar a estimativa técnica antes de iniciar o trabalho.',
    );
}
