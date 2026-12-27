#!/usr/bin/env bash
# Habilita a atribuição só na API descartável. Nenhum pedido chega ao GitHub.
set -euo pipefail
cd "$(dirname "$0")/.."
export FEATURE_TICKET_COMMERCIAL_ORGANIZATION_ON_CREATE=true
export NODE_OPTIONS="--require=$PWD/apps/web-e2e/github-offline.cjs"
exec scripts/e2e_isolated.sh commercial-opening- --workers=1 "$@"
