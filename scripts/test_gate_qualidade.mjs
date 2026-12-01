// Prova, por asserção, o gate de qualidade do CI (#606, AC-04 e AC-05 da SPEC #598).
// Rodar: node --test scripts/test_gate_qualidade.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  catracaAtualizada,
  compararComCatraca,
  contarAchadosDoEslint,
} from './gate/catraca-lint.mjs';
import { arquivosParaConferirFormato } from './gate/prettier-alterados.mjs';

const aviso = (ruleId) => ({ severity: 1, ruleId });
const erro = (ruleId) => ({ severity: 2, ruleId });

test('conta erros e avisos por regra somando todos os arquivos', () => {
  const contagem = contarAchadosDoEslint([
    {
      messages: [aviso('id-denylist'), aviso('complexity'), erro('max-lines')],
    },
    { messages: [aviso('id-denylist')] },
    { messages: [] },
  ]);
  assert.deepEqual(contagem, {
    erros: 1,
    avisosPorRegra: { complexity: 1, 'id-denylist': 2 },
  });
});

test('erro de sintaxe (sem regra) conta como erro', () => {
  const contagem = contarAchadosDoEslint([
    { messages: [{ severity: 2, ruleId: null, fatal: true }] },
  ]);
  assert.equal(contagem.erros, 1);
});

const catraca = { 'id-denylist': 704, complexity: 66 };

test('mesma contagem da catraca aprova', () => {
  const r = compararComCatraca(
    { erros: 0, avisosPorRegra: { 'id-denylist': 704, complexity: 66 } },
    catraca,
  );
  assert.equal(r.aprovado, true);
});

test('qualquer erro reprova, mesmo com os avisos iguais', () => {
  const r = compararComCatraca(
    { erros: 1, avisosPorRegra: { 'id-denylist': 704, complexity: 66 } },
    catraca,
  );
  assert.equal(r.aprovado, false);
  assert.match(r.linhas.join('\n'), /1 erro/);
});

test('aviso acima da catraca reprova e diz a regra e os números', () => {
  const r = compararComCatraca(
    { erros: 0, avisosPorRegra: { 'id-denylist': 705, complexity: 66 } },
    catraca,
  );
  assert.equal(r.aprovado, false);
  assert.match(r.linhas.join('\n'), /id-denylist.*705.*704/);
});

test('cair numa regra não compensa subir em outra', () => {
  const r = compararComCatraca(
    { erros: 0, avisosPorRegra: { 'id-denylist': 700, complexity: 67 } },
    catraca,
  );
  assert.equal(r.aprovado, false);
  assert.match(r.linhas.join('\n'), /complexity/);
});

test('regra nova, fora da catraca, conta a partir de zero', () => {
  const r = compararComCatraca(
    {
      erros: 0,
      avisosPorRegra: { 'id-denylist': 704, complexity: 66, 'max-lines': 1 },
    },
    catraca,
  );
  assert.equal(r.aprovado, false);
  assert.match(r.linhas.join('\n'), /max-lines.*1.*0/);
});

// Queda aprova (AC-04: o gate falha só por erro ou por aumento). Reprovar na queda travaria a fila
// quando dois PRs baixam a catraca para o mesmo número e o grupo de merge fica abaixo dela
// (achado do QA no #622). A queda só lembra de baixar a catraca.
test('aviso abaixo da catraca aprova e lembra o comando para baixá-la', () => {
  const r = compararComCatraca(
    { erros: 0, avisosPorRegra: { 'id-denylist': 703, complexity: 66 } },
    catraca,
  );
  assert.equal(r.aprovado, true);
  assert.deepEqual(r.linhas, []);
  assert.match(r.lembretes.join('\n'), /id-denylist.*703.*704/);
  assert.match(r.lembretes.join('\n'), /--atualizar/);
});

test('regra que zerou aprova e entra no lembrete', () => {
  const r = compararComCatraca(
    { erros: 0, avisosPorRegra: { 'id-denylist': 704 } },
    catraca,
  );
  assert.equal(r.aprovado, true);
  assert.match(r.lembretes.join('\n'), /complexity: 0 avisos, catraca 66/);
});

test('subida reprova mesmo com queda em outra regra, e o lembrete continua', () => {
  const r = compararComCatraca(
    { erros: 0, avisosPorRegra: { 'id-denylist': 700, complexity: 67 } },
    catraca,
  );
  assert.equal(r.aprovado, false);
  assert.doesNotMatch(r.linhas.join('\n'), /id-denylist/);
  assert.match(r.lembretes.join('\n'), /id-denylist/);
});

test('sem queda, nenhum lembrete', () => {
  const r = compararComCatraca(
    { erros: 0, avisosPorRegra: { 'id-denylist': 704, complexity: 66 } },
    catraca,
  );
  assert.deepEqual(r.lembretes, []);
});

test('--atualizar baixa as regras que caíram e tira as que zeraram', () => {
  const r = catracaAtualizada(
    { erros: 0, avisosPorRegra: { 'id-denylist': 690 } },
    catraca,
  );
  assert.deepEqual(r, { catraca: { 'id-denylist': 690 }, recusadas: [] });
});

test('--atualizar nunca sobe uma regra: subir é decisão revisada, não comando', () => {
  const r = catracaAtualizada(
    {
      erros: 0,
      avisosPorRegra: { 'id-denylist': 710, complexity: 60, 'max-lines': 2 },
    },
    catraca,
  );
  assert.deepEqual(r.catraca, {
    complexity: 60,
    'id-denylist': 704,
  });
  assert.deepEqual(r.recusadas, ['id-denylist', 'max-lines']);
});

test('formato: só .ts e .tsx dentro de apps/, com ou sem teste', () => {
  assert.deepEqual(
    arquivosParaConferirFormato([
      'apps/api/src/tickets/tickets.service.ts',
      'apps/web/src/pages/UsersPage.test.tsx',
      'apps/web/src/index.css',
      'scripts/medir_qualidade.py',
      'docs/delivery/controle-lint-refatoracao.md',
      'libs/x/src/a.ts',
      '',
    ]),
    [
      'apps/api/src/tickets/tickets.service.ts',
      'apps/web/src/pages/UsersPage.test.tsx',
    ],
  );
});

test('formato: .d.ts e arquivos de dist/node_modules ficam de fora', () => {
  assert.deepEqual(
    arquivosParaConferirFormato([
      'apps/web/src/vite-env.d.ts',
      'apps/api/dist/main.ts',
      'apps/web/node_modules/x/index.ts',
    ]),
    [],
  );
});
