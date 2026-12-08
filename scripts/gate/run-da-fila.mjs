// Decide se o CI do push na main pode pular a suíte (#655): só quando a fila de merge já aprovou
// este mesmo commit. Na dúvida (merge direto, run não encontrado, API fora do ar), roda tudo.
// Uso: passo do job `run-da-fila` em .github/workflows/ci.yml. Testes: scripts/test_run_da_fila.mjs
//
// Por que comparar o commit e não a árvore: a fila avança a main para o próprio commit que testou
// (o run de merge_group e o do push têm o mesmo head_sha), e mesmo commit implica mesma árvore.
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const rodarTudo = (motivo) => ({ run: null, motivo });

async function consultarGitHub(caminho) {
  const resposta = await fetch(process.env.GITHUB_API_URL + caminho, {
    headers: { authorization: `Bearer ${process.env.GH_TOKEN}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status} em ${caminho}`);
  return resposta.json();
}

export async function procurarRunDaFila(ambiente, consultar = consultarGitHub) {
  const { GITHUB_REPOSITORY: repositorio, GITHUB_SHA: sha } = ambiente;
  if (
    ambiente.GITHUB_EVENT_NAME !== 'push' ||
    ambiente.GITHUB_REF !== 'refs/heads/main'
  )
    return rodarTudo('não é push na main');
  // "Re-run all jobs" é o jeito de forçar a suíte inteira num commit da main.
  if (ambiente.GITHUB_RUN_ATTEMPT !== '1')
    return rodarTudo('reexecução manual');
  try {
    const { workflow_runs: runs } = await consultar(
      `/repos/${repositorio}/actions/workflows/ci.yml/runs?event=merge_group&status=success&head_sha=${sha}`,
    );
    const aprovado = runs.find(
      (run) =>
        run.event === 'merge_group' &&
        run.conclusion === 'success' &&
        run.head_sha === sha &&
        run.head_branch.startsWith('gh-readonly-queue/main/'),
    );
    if (!aprovado)
      return rodarTudo(`nenhum run da fila aprovado para o commit ${sha}`);
    // Os PRs só leem o cache do pnpm gravado na ref da main, e quem o grava é a suíte do push. Com
    // lockfile novo (ou cache expirado), pular deixaria todo PR seguinte instalando do zero.
    const chave = ambiente.CHAVE_DO_CACHE;
    const { actions_caches: caches } = await consultar(
      `/repos/${repositorio}/actions/caches?ref=refs/heads/main&key=${chave}`,
    );
    if (!caches.some((c) => c.ref === 'refs/heads/main' && c.key === chave))
      return rodarTudo(`a main ainda não tem o cache ${chave}`);
    return {
      run: aprovado.id,
      motivo: `a fila aprovou o commit ${sha} no run ${aprovado.id}`,
    };
  } catch (erro) {
    return rodarTudo(`consulta ao GitHub falhou: ${erro.message}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { run, motivo } = await procurarRunDaFila(process.env);
  console.log(`${run ? 'Suíte pulada' : 'Suíte inteira'}: ${motivo}`);
  if (run && process.env.GITHUB_OUTPUT)
    appendFileSync(process.env.GITHUB_OUTPUT, `run=${run}\n`);
}
