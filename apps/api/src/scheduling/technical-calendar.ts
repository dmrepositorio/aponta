import type { BusinessHour, Holiday } from '@prisma/client';

export function technicalDueAt(
  start: Date,
  minutes: number,
  businessHours: Pick<BusinessHour, 'weekday' | 'startTime' | 'endTime'>[],
  holidays: Pick<Holiday, 'date'>[],
): Date {
  return start;
}
