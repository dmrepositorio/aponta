#!/usr/bin/env bash
set -euo pipefail

# O Playwright roda apt-get via sudo. No runner descartável, limite essa etapa
# às fontes do Ubuntu para que um 403 de um fornecedor externo não impeça o E2E.
[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted ]] || exit 2
config=/etc/apt/apt.conf.d/99aponta-playwright
[[ ! -e "$config" ]] || exit 2
trap 'sudo rm -f -- "$config"' EXIT
{
  echo 'Dir::Etc::sourceparts "-";'
  if [[ -f /etc/apt/sources.list.d/ubuntu.sources ]]; then
    echo 'Dir::Etc::sourcelist "/etc/apt/sources.list.d/ubuntu.sources";'
  fi
  echo 'Acquire::Retries "2";'
} | sudo tee "$config" >/dev/null

for attempt in 1 2 3; do
  if pnpm exec playwright install --with-deps chromium; then
    exit 0
  else
    status=$?
  fi
  if [[ $attempt == 3 ]]; then exit "$status"; fi
  echo "::warning::Instalação do Chromium falhou na tentativa $attempt. Nova tentativa em $((attempt * 5)) s."
  sleep "$((attempt * 5))"
done
