import { BadRequestException } from '@nestjs/common';
import type { BusinessHour, Holiday } from '@prisma/client';
import { addBusinessHours } from './business-hours';

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

// A tela persiste HH:mm civil. O algoritmo de janelas lê campos UTC e feriados por data.
function wallTime(instant: Date) {
  const parts = Object.fromEntries(
    clock.formatToParts(instant).map((part) => [part.type, Number(part.value)]),
  );
  return Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
    instant.getUTCMilliseconds(),
  );
}

export function technicalDueAt(
  start: Date,
  minutes: number,
  businessHours: Pick<BusinessHour, 'weekday' | 'startTime' | 'endTime'>[],
  holidays: Pick<Holiday, 'date'>[],
): Date {
  if (!businessHours.length)
    return new Date(start.getTime() + minutes * 60_000);
  const localStart = wallTime(start);
  let localEnd: Date;
  try {
    // 525600 minutos ocupam 1095 dias de trabalho em uma mesa de 8h/dia.
    localEnd = addBusinessHours(
      new Date(localStart),
      minutes / 60,
      businessHours,
      holidays,
      7305,
    );
  } catch {
    throw new BadRequestException(
      'Expediente insuficiente para calcular o prazo técnico em até 20 anos.',
    );
  }
  const candidate = new Date(start.getTime() + localEnd.getTime() - localStart);
  // Corrige também a mudança de offset nos atendimentos históricos.
  return new Date(
    candidate.getTime() + localEnd.getTime() - wallTime(candidate),
  );
}
