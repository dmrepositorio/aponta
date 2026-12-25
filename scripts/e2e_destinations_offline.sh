#!/usr/bin/env bash
# API real com credencial descartável e fronteira HTTP do GitHub simulada.
set -euo pipefail
cd "$(dirname "$0")/.."
export NX_DAEMON=false E2E_DESTINATIONS_OFFLINE=true FEATURE_GITHUB_DESTINOS=true
export GITHUB_APP_ID=1 GITHUB_APP_INSTALLATION_ID=42 GITHUB_DESTINATION_OWNER=dmrepositorio
export GITHUB_DESTINATION_DEFAULT_PROJECTS='{}'
GITHUB_APP_PRIVATE_KEY=$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 2>/dev/null)
export GITHUB_APP_PRIVATE_KEY
export NODE_OPTIONS="--require=$PWD/apps/web-e2e/destinations-offline.cjs"
exec scripts/e2e_isolated.sh technical-deliveries.spec
