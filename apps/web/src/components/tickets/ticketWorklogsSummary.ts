// Totais, autores, filtro e ordenação do histórico de apontamentos (issue 674). Era o trecho de contas do
// componente, recalculado a cada render como antes.
import type { AttendanceType, Worklog } from '../../hooks/useWorklogs';

export function summarizeWorklogs(
  worklogs: Worklog[],
  {
    filterAuthorId,
    filterAttendance,
    sortDir,
    expandedRows,
  }: {
    filterAuthorId: string;
    filterAttendance: '' | AttendanceType;
    sortDir: 'asc' | 'desc';
    expandedRows: Record<string, boolean>;
  },
) {
  const totalMinutes = worklogs.reduce((acc, wl) => acc + wl.minutes, 0);
  const billableMinutes = worklogs
    .filter((wl) => wl.billable)
    .reduce((acc, wl) => acc + wl.minutes, 0);
  const nonBillableMinutes = totalMinutes - billableMinutes;

  const uniqueAgentsCount = new Set(
    worklogs
      .map((wl) => wl.authorId || (wl.author as { id?: string })?.id)
      .filter(Boolean),
  ).size;

  const authorOptions = Array.from(
    new Map(
      worklogs
        .map((wl) => {
          const id = wl.authorId || wl.author?.id || '';
          return [id, wl.author?.name || 'Técnico'] as const;
        })
        .filter(([id]) => Boolean(id)),
    ).entries(),
  );

  const visibleWorklogs = worklogs
    .filter((wl) => {
      const authorId = wl.authorId || wl.author?.id || '';
      if (filterAuthorId && authorId !== filterAuthorId) return false;
      if (filterAttendance && wl.attendanceType !== filterAttendance)
        return false;
      return true;
    })
    .slice()
    .sort((a, b) => {
      const delta =
        new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
      return sortDir === 'asc' ? delta : -delta;
    });

  const visibleTotalMinutes = visibleWorklogs.reduce(
    (acc, wl) => acc + wl.minutes,
    0,
  );
  const visibleTotalValue = visibleWorklogs.some(
    (wl) => wl.valueCents == null && wl.value == null,
  )
    ? null
    : visibleWorklogs.reduce(
        (acc, wl) =>
          acc + (wl.valueCents != null ? wl.valueCents / 100 : (wl.value ?? 0)),
        0,
      );
  const allRowsExpanded =
    visibleWorklogs.length > 0 &&
    visibleWorklogs.every((wl) => Boolean(expandedRows[wl.id]));

  return {
    totalMinutes,
    billableMinutes,
    nonBillableMinutes,
    uniqueAgentsCount,
    authorOptions,
    visibleWorklogs,
    visibleTotalMinutes,
    visibleTotalValue,
    allRowsExpanded,
  };
}
