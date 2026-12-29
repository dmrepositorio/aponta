import { technicalDueAt } from './technical-calendar';

const windows = [1, 2, 3, 4, 5].flatMap((weekday) => [
  { weekday, startTime: '08:00', endTime: '12:00' },
  { weekday, startTime: '14:00', endTime: '18:00' },
]);
const friday = new Date('2026-12-18T16:00:00-03:00');

describe('Prazo técnico em minutos úteis de Brasília', () => {
  it.each([
    [240, '2026-12-21T10:00:00-03:00'],
    [480, '2026-12-21T16:00:00-03:00'],
    [241, '2026-12-21T10:01:00-03:00'],
  ] as const)(
    'soma %i minutos a partir de sexta às 16h',
    (minutes, expected) => {
      expect(technicalDueAt(friday, minutes, windows, [])).toEqual(
        new Date(expected),
      );
    },
  );
  it('pula a segunda de feriado, preservando o dia civil da mesa', () => {
    expect(
      technicalDueAt(friday, 480, windows, [{ date: new Date('2026-12-21') }]),
    ).toEqual(new Date('2026-12-22T16:00:00-03:00'));
  });
  it('sem expediente configurado a mesa atende 24/7', () => {
    expect(technicalDueAt(friday, 480, [], [])).toEqual(
      new Date('2026-12-19T00:00:00-03:00'),
    );
  });
  it('comporta a estimativa máxima de 525600 minutos em expediente de 40h semanais', () => {
    const monday = new Date('2026-12-21T08:00:00-03:00');
    const lastFriday = new Date(
      monday.getTime() + (218 * 7 + 4) * 86400000 + 10 * 3600000,
    );
    expect(technicalDueAt(monday, 525600, windows, [])).toEqual(lastFriday);
  });
});
