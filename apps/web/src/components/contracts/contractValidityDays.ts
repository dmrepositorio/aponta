import { brasiliaDateString, brasiliaTimeString } from '../../lib/brasiliaTime';

// End dates entered in the form include the entire selected civil day.
export function contractValidityDay(
  value?: string | null,
  end = false,
): string {
  if (!value) return '';
  if (value.length === 10) return value;
  const instant = new Date(value);
  const isEndBoundary =
    end &&
    brasiliaTimeString(instant) === '00:00' &&
    instant.getUTCSeconds() === 0 &&
    instant.getUTCMilliseconds() === 0;
  return brasiliaDateString(
    new Date(instant.getTime() - (isEndBoundary ? 1 : 0)),
  );
}
export function nextCivilDay(day: string): string {
  return new Date(Date.parse(day + 'T00:00:00Z') + 86400000)
    .toISOString()
    .slice(0, 10);
}
