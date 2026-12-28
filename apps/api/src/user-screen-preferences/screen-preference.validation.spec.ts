import { BadRequestException } from '@nestjs/common';
import { validateScreenPreference } from './screen-preference.validation';

const widths = (count: number) =>
  Object.fromEntries(
    Array.from({ length: count }, (_, i) => [`col-${i}`, 100]),
  );

describe('grid.columnSizing', () => {
  it('aceita preferências antigas, limites inclusivos e larguras fracionárias', () => {
    validateScreenPreference({ grid: { columnOrder: ['title'] } });
    validateScreenPreference({ grid: { columnSizing: widths(200) } });
    validateScreenPreference({
      grid: { columnSizing: { title: 48, status: 2048, custom_1: 112.5 } },
    });
  });

  it.each(
    [
      null,
      [],
      'title',
      { title: 47.9 },
      { title: 2048.1 },
      { title: Infinity },
      { title: NaN },
      { title: '100' },
      { '': 100 },
      { 'a b': 100 },
      { ['x'.repeat(65)]: 100 },
      { ['__proto__']: 100 },
      { constructor: 100 },
      { prototype: 100 },
      widths(201),
    ].map((columnSizing) => ({ columnSizing })),
  )('rejeita mapa inválido %#', ({ columnSizing }) => {
    expect(() => validateScreenPreference({ grid: { columnSizing } })).toThrow(
      BadRequestException,
    );
  });
});

describe('theme (#721)', () => {
  it.each(['light', 'dark', 'system'])('aceita %s', (theme) => {
    expect(() => validateScreenPreference({ theme })).not.toThrow();
  });

  it.each(['azul', '', null, 1])('rejeita %p', (theme) => {
    expect(() => validateScreenPreference({ theme })).toThrow(
      BadRequestException,
    );
  });
});
