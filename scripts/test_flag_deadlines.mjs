import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flagDeadlineWarnings } from './flag-deadlines.mjs';
import { flagProblems } from '../apps/api/src/feature-flags/feature-flags.ts';

const flag = {
  key: 'teste',
  owner: 'equipe',
  description: 'Exemplo',
  defaultValue: false,
  removeBy: '2027-01-01',
};

test('avisa com 14 dias de antecedência, mas não com 15, na virada do ano UTC', () => {
  const flags = [
    { ...flag, key: 'limite', removeBy: '2027-01-14' },
    { ...flag, key: 'distante', removeBy: '2027-01-15' },
  ];
  const warnings = flagDeadlineWarnings(
    flags,
    new Date('2026-12-31T23:59:59Z'),
  );
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /^::warning::.*limite.*equipe.*2027-01-14 UTC/);
});

test('avisa no dia do prazo até o último instante UTC sem antecipar o bloqueio', () => {
  const today = new Date('2027-01-01T20:59:59.999-03:00');
  const [warning] = flagDeadlineWarnings([flag], today);
  assert.match(warning, /^::warning::.*vence hoje.*2027-01-01 UTC/);
  assert.deepEqual(flagProblems([flag], today), []);
});

test('vencida gera aviso e continua bloqueada pelo teste de registro da API', () => {
  const tomorrow = new Date('2027-01-01T21:00:00-03:00');
  const [warning] = flagDeadlineWarnings([flag], tomorrow);
  assert.match(warning, /^::warning::.*vencida.*2027-01-01 UTC/);
  assert.equal(flagProblems([flag], tomorrow).length, 1);
});

test('dados do registro não podem emitir outro comando do Actions', () => {
  const unsafe = { ...flag, key: 'teste%0A', owner: 'time\r\n::error::texto' };
  const [warning] = flagDeadlineWarnings([unsafe], new Date('2027-01-01'));
  assert.match(warning, /^::warning::.*teste%250A.*time%0D%0A::error::texto/);
  assert.doesNotMatch(warning, /[\r\n]/);
});
