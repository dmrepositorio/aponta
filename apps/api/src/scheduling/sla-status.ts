export type SlaStatus = 'ON_TRACK' | 'AT_RISK' | 'BREACHED';

/** Fraction of the elapsed window at which a still-open SLA becomes "at risk". */
const AT_RISK_THRESHOLD = 0.8;

/**
 * Classifies a single SLA deadline (response OR resolve) relative to `now`:
 *  - `null` when there is no deadline configured at all (e.g. legacy data).
 *  - `BREACHED` once `now` has reached or passed the deadline.
 *  - `AT_RISK` once 80% or more of the [createdAt, deadline] window has
 *    elapsed but the deadline hasn't been reached yet.
 *  - `ON_TRACK` otherwise.
 *
 * Pure function of (createdAt, deadline, now) — callers decide which
 * deadline (response/resolve) and whether a resolved/closed ticket should
 * even be evaluated (a ticket already resolved before its deadline should
 * not flip to BREACHED later just because wall-clock time moved on; that
 * policy lives in the caller, not here).
 */
export function getSlaStatus(
  createdAt: Date,
  deadline: Date | null,
  now: Date,
  slaAccumulatedPauseTime = 0,
  slaPausedAt: Date | null = null,
): SlaStatus | null {
  if (!deadline) {
    return null;
  }

  const pauseMs = slaPauseMs(now, slaAccumulatedPauseTime, slaPausedAt);
  if (deadline.getTime() + pauseMs <= now.getTime()) return 'BREACHED';
  const { intervalMs, fraction } = slaClock(createdAt, deadline, now, pauseMs);
  if (intervalMs + pauseMs <= 0) return 'AT_RISK';
  return fraction >= AT_RISK_THRESHOLD ? 'AT_RISK' : 'ON_TRACK';
}

// A barra e a classificação precisam usar o mesmo denominador, mesmo com pausas.
export function slaClock(
  createdAt: Date,
  deadline: Date,
  now: Date,
  pauseMs: number,
) {
  const intervalMs = deadline.getTime() - createdAt.getTime();
  const activeMs = now.getTime() - createdAt.getTime() - pauseMs;
  return {
    intervalMs,
    remainingMs: deadline.getTime() + pauseMs - now.getTime(),
    fraction: activeMs / intervalMs,
  };
}

export function slaPauseMs(
  now: Date,
  accumulatedMinutes = 0,
  pausedAt: Date | null = null,
): number {
  const currentMs = pausedAt
    ? Math.max(0, now.getTime() - pausedAt.getTime())
    : 0;
  return accumulatedMinutes * 60000 + currentMs;
}
