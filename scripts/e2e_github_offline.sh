#!/usr/bin/env bash
# Banco descartável e credenciais efêmeras. Intercepta só a fronteira HTTP do GitHub.
set -euo pipefail
cd "$(dirname "$0")/.."
export NX_DAEMON=false E2E_GITHUB_OFFLINE=true FEATURE_GITHUB_CRIAR_ISSUE=true
export GITHUB_APP_ID=1 GITHUB_APP_INSTALLATION_ID=42 FEATURE_GITHUB_DESTINOS=true GITHUB_DESTINATION_OWNER=dmrepositorio
export GITHUB_LINK_REPOSITORIES=dmrepositorio/aponta,dmrepositorio/snk-java-fiscal-acoffline
GITHUB_APP_PRIVATE_KEY=$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 2>/dev/null)
export GITHUB_APP_PRIVATE_KEY
export NODE_OPTIONS="--require=$PWD/apps/web-e2e/github-offline.cjs"
exec scripts/e2e_isolated.sh ticket-github.spec
