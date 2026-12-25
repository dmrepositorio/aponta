import { resolveTechnicalRepositories } from './technical-repository';
const java = { prefix: 'snk-java', aliases: [] };
const repo = (name: string) => ({ name, owner: 'dm', archived: false });
const invalid = [
  repo('snk-java-xabc'),
  repo('snk-java-abc-x'),
  repo('snk-bd-abc'),
  repo('snk-java--abc'),
  repo('snk-javaabc'),
  repo('snk-java-' + 'a'.repeat(33) + '-abc'),
  { ...repo('snk-java-abc'), archived: true },
  { ...repo('snk-java-abc'), owner: 'outro' },
];
it('exige segmento completo e distingue ausência de resultado de falha de consulta', () => {
  expect(resolveTechnicalRepositories(invalid, 'dm', java, 'abc')).toEqual({
    matches: [],
    selected: null,
  });
  expect(() => resolveTechnicalRepositories(null, 'dm', java, 'abc')).toThrow();
});
it('seleciona o único compatível preservando a caixa do nome real e reconhece aliases', () => {
  const existing = repo('Snk-Integra-abC');
  expect(
    resolveTechnicalRepositories(
      [...invalid, existing],
      'DM',
      { prefix: 'snk-integracao', aliases: ['snk-integra'] },
      'abc',
    ),
  ).toEqual({ matches: [existing], selected: existing });
});
it('não decide entre várias opções, inclusive especialidade igual ao acrônimo', () => {
  const matches = [
    'snk-java-abc',
    'snk-java-fiscal-abc',
    'snk-java-abc-abc',
  ].map(repo);
  expect(
    resolveTechnicalRepositories([...invalid, ...matches], 'dm', java, 'abc'),
  ).toEqual({ matches, selected: null });
  expect(
    resolveTechnicalRepositories(matches, 'dm', java, 'abc', 'abc'),
  ).toEqual({ matches: [matches[2]], selected: matches[2] });
});
