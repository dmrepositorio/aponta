// Liga em `.claude/skills` cada skill do pacote fixado em `.agents/skills` (issue 610).
// Por quê: o Claude Code só lê `.claude/skills`, e o Codex lê `.agents/skills`. Uma pasta só,
// fixada pelo `skills-lock.json`, sem segunda cópia.
// Por que não um link versionado no Git (o PR 611): no Windows, com `core.symlinks=false` (o
// padrão), o link vira um arquivo de texto no checkout e o Claude fica sem as skills. Por que não
// `postinstall`: os Dockerfiles copiam só o `package.json` antes do `pnpm install`, e o script
// não existiria ali.
// No Windows a ligação é uma junção, que não exige administrador nem modo de desenvolvedor.
// Uma pasta real que já está em `.claude/skills` nunca é tocada: ou é skill própria do projeto
// (`humanizer`, versionada) ou uma cópia local que a pessoa decide apagar.
// Rodar: pnpm preparar:claude
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function prepararSkillsClaude({ raiz, plataforma = process.platform }) {
  const origem = path.join(raiz, '.agents/skills');
  const destino = path.join(raiz, '.claude/skills');
  const resultado = { criados: [], mantidos: [], conflitos: [] };
  if (!fs.existsSync(origem)) return resultado;
  fs.mkdirSync(destino, { recursive: true });

  const skills = fs
    .readdirSync(origem, { withFileTypes: true })
    .filter((item) => item.isDirectory() && fs.existsSync(path.join(origem, item.name, 'SKILL.md')))
    .map((item) => item.name)
    .sort();

  for (const nome of skills) {
    const alvo = path.join(origem, nome);
    const ligacao = path.join(destino, nome);
    let existente = null;
    try {
      existente = fs.lstatSync(ligacao);
    } catch {
      // não existe: cria abaixo
    }
    if (existente) {
      let apontaProAlvo = false;
      try {
        apontaProAlvo =
          existente.isSymbolicLink() && fs.realpathSync(ligacao) === fs.realpathSync(alvo);
      } catch {
        // Ligação quebrada (o alvo sumiu): vira conflito para a pessoa apagar, sem parar as outras.
      }
      resultado[apontaProAlvo ? 'mantidos' : 'conflitos'].push(nome);
      continue;
    }
    if (plataforma === 'win32') fs.symlinkSync(alvo, ligacao, 'junction');
    else fs.symlinkSync(path.relative(destino, alvo), ligacao, 'dir');
    resultado.criados.push(nome);
  }
  return resultado;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const { criados, mantidos, conflitos } = prepararSkillsClaude({ raiz });
  console.log(`.claude/skills: ${criados.length} ligadas agora, ${mantidos.length} já ligadas.`);
  if (conflitos.length) {
    console.log(
      `Pastas reais ou ligações quebradas com o nome de uma skill do pacote, não tocadas (apague para usar a versão fixada): ${conflitos.join(', ')}`,
    );
  }
}
