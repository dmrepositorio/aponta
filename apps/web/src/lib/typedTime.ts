/** Horário digitado ("0800", "8:00" ou "08:00") como HH:MM; null se incompleto ou inválido. */
export function parseTypedTime(typed: string): string | null {
  const match = /^(\d{2})(\d{2})$|^(\d{1,2}):(\d{2})$/.exec(typed.trim());
  if (!match) return null;
  const hours = Number(match[1] ?? match[3]);
  const minutes = Number(match[2] ?? match[4]);
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}
