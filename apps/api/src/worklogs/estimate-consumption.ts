import type { WorklogApprovalStatus } from '@prisma/client';

interface MinutesGroup {
  approvalStatus: WorklogApprovalStatus | null;
  _sum: { minutes: number | null };
}

// Uma pendência já consome o saldo. A aprovação muda sua situação sem somá-la novamente.
export function estimateConsumption(groups: MinutesGroup[]) {
  let consumedMinutes = 0;
  let pendingMinutes = 0;
  for (const { approvalStatus, _sum } of groups) {
    if (approvalStatus === 'REJECTED') continue;
    const minutes = _sum.minutes ?? 0;
    consumedMinutes += minutes;
    if (approvalStatus === 'PENDING') pendingMinutes += minutes;
  }
  return { consumedMinutes, pendingMinutes };
}
