// Esconde valores de quem não pode vê-los e marca a convenção de horário do snapshot (#623:
// saiu do WorklogsService sem mudar o texto). Usado pelo lançamento, pela listagem e pela exclusão.

export function maskValue<
  T extends {
    value?: number | null;
    valueCents?: number | null;
    costCents?: number | null;
    valuationSnapshot?: unknown;
    bonusReason?: string | null;
  },
>(log: T, canViewValues: boolean): T {
  const snapshot = log.valuationSnapshot as {
    timeConvention?: string;
  } | null;
  const timed =
    snapshot?.timeConvention === 'UTC'
      ? { ...log, timeConvention: 'UTC' }
      : log;
  if (canViewValues) return timed;
  return {
    ...timed,
    value: null,
    valueCents: null,
    costCents: null,
    bonusReason: null,
    valuationSnapshot: null,
  };
}
