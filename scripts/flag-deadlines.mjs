import { FEATURE_FLAGS } from '../apps/api/src/feature-flags/feature-flags.ts';

const NOTICE_DAYS = 14;

// Cada anotação ocupa uma linha. Escape o percentual antes das quebras de linha.
function warning(message) {
  const escaped = message
    .replaceAll('%', '%25')
    .replaceAll('\r', '%0D')
    .replaceAll('\n', '%0A');
  return `::warning::${escaped}`;
}

export function flagDeadlineWarnings(flags, now) {
  // Mesmo corte de dia UTC de flagProblems, que continua responsável pelo bloqueio.
  const today = now.toISOString().slice(0, 10);
  const horizon = new Date(now);
  horizon.setUTCDate(horizon.getUTCDate() + NOTICE_DAYS);
  const lastDay = horizon.toISOString().slice(0, 10);
  const warnings = [];
  for (const { key, owner, removeBy } of flags) {
    if (removeBy > lastDay) continue;
    let status = 'vence em';
    if (removeBy < today) status = 'vencida em';
    else if (removeBy === today) status = 'vence hoje,';
    warnings.push(
      warning(`Flag ${key} (responsável ${owner}) ${status} ${removeBy} UTC.`),
    );
  }
  return warnings;
}

if (import.meta.main) {
  for (const line of flagDeadlineWarnings(FEATURE_FLAGS, new Date())) {
    console.log(line);
  }
}
