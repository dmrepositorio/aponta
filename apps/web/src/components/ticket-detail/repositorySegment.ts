export function validSegment(value: string) {
  return value.length <= 32 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}
export const formatHint =
  'Use até 32 letras sem acento, números ou hífens entre palavras.';
