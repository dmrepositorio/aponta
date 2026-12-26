#!/usr/bin/env bash
# API real com credencial descartável e fronteira HTTP do GitHub simulada.
set -euo pipefail
cd "$(dirname "$0")/.."
export NX_DAEMON=false E2E_DESTINATIONS_OFFLINE=true FEATURE_GITHUB_DESTINOS=true FEATURE_GITHUB_CRIAR_REPOSITORIOS=true
export FEATURE_GITHUB_CHAMADO=true FEATURE_GITHUB_CRIAR_ISSUE=true FEATURE_GITHUB_ISSUES_POR_ENTREGA=true
export GITHUB_LINK_REPOSITORIES=''
export GITHUB_APP_ID=1 GITHUB_APP_INSTALLATION_ID=42 GITHUB_DESTINATION_OWNER=dmrepositorio
GITHUB_APP_PRIVATE_KEY=$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 2>/dev/null)
export GITHUB_APP_PRIVATE_KEY
export NODE_OPTIONS="--require=$PWD/apps/web-e2e/github-offline.cjs"
exec scripts/e2e_isolated.sh technical-deliveries.spec
