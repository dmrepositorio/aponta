// Testes do `scripts/preparar-skills-claude.mjs` (issue 610): o Claude Code lê as skills em
// `.claude/skills`, e o pacote fixado no `skills-lock.json` fica em `.agents/skills`.
// Rodar: node --test scripts/test_preparar_skills_claude.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { prepararSkillsClaude } from './preparar-skills-claude.mjs';

function montarRepo() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-claude-'));
  for (const nome of ['spec-driven-development', 'code-review-and-quality']) {
    fs.mkdirSync(path.join(raiz, '.agents/skills', nome), { recursive: true });
    fs.writeFileSync(path.join(raiz, '.agents/skills', nome, 'SKILL.md'), `# ${nome}\n`);
  }
  // Pasta sem SKILL.md (ex.: referências compartilhadas) não é skill.
  fs.mkdirSync(path.join(raiz, '.agents/skills/sem-skill'), { recursive: true });
  return raiz;
}

const lerSkill = (raiz, nome) =>
  fs.readFileSync(path.join(raiz, '.claude/skills', nome, 'SKILL.md'), 'utf8');

test('liga cada skill do pacote em .claude/skills e ignora pasta sem SKILL.md', () => {
  const raiz = montarRepo();
  const resultado = prepararSkillsClaude({ raiz });
  assert.deepEqual(resultado.criados.sort(), ['code-review-and-quality', 'spec-driven-development']);
  assert.equal(lerSkill(raiz, 'spec-driven-development'), '# spec-driven-development\n');
  assert.equal(
    fs.realpathSync(path.join(raiz, '.claude/skills/code-review-and-quality')),
    fs.realpathSync(path.join(raiz, '.agents/skills/code-review-and-quality')),
  );
  assert.equal(fs.existsSync(path.join(raiz, '.claude/skills/sem-skill')), false);
});

test('rodar de novo não recria nada', () => {
  const raiz = montarRepo();
  prepararSkillsClaude({ raiz });
  const segunda = prepararSkillsClaude({ raiz });
  assert.deepEqual(segunda.criados, []);
  assert.deepEqual(segunda.mantidos.sort(), ['code-review-and-quality', 'spec-driven-development']);
});

test('não toca pasta real que já existe com o nome de uma skill do pacote', () => {
  const raiz = montarRepo();
  const copia = path.join(raiz, '.claude/skills/spec-driven-development');
  fs.mkdirSync(copia, { recursive: true });
  fs.writeFileSync(path.join(copia, 'SKILL.md'), 'copia local\n');
  const resultado = prepararSkillsClaude({ raiz });
  assert.deepEqual(resultado.conflitos, ['spec-driven-development']);
  assert.equal(lerSkill(raiz, 'spec-driven-development'), 'copia local\n');
  assert.deepEqual(resultado.criados, ['code-review-and-quality']);
});

test('preserva as skills próprias de .claude/skills (ex.: humanizer)', () => {
  const raiz = montarRepo();
  const propria = path.join(raiz, '.claude/skills/humanizer');
  fs.mkdirSync(propria, { recursive: true });
  fs.writeFileSync(path.join(propria, 'SKILL.md'), '# humanizer\n');
  prepararSkillsClaude({ raiz });
  assert.equal(lerSkill(raiz, 'humanizer'), '# humanizer\n');
  assert.equal(fs.lstatSync(propria).isSymbolicLink(), false);
});

test('sem .agents/skills não faz nada e não falha', () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-claude-vazio-'));
  const resultado = prepararSkillsClaude({ raiz });
  assert.deepEqual(resultado, { criados: [], mantidos: [], conflitos: [] });
});

test('ligação quebrada vira conflito e não interrompe as outras skills', () => {
  const raiz = montarRepo();
  // Cenário real: uma junção antiga cujo alvo sumiu (skill removida do pacote e recriada depois).
  const quebrada = path.join(raiz, '.claude/skills/code-review-and-quality');
  fs.mkdirSync(path.dirname(quebrada), { recursive: true });
  const alvoSumido = path.join(raiz, 'alvo-que-nao-existe');
  if (process.platform === 'win32') fs.symlinkSync(alvoSumido, quebrada, 'junction');
  else fs.symlinkSync(alvoSumido, quebrada, 'dir');
  const resultado = prepararSkillsClaude({ raiz });
  assert.deepEqual(resultado.conflitos, ['code-review-and-quality']);
  assert.deepEqual(resultado.criados, ['spec-driven-development']);
});
