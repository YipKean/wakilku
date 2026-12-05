#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)'; then
  if [[ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]]; then
    source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
    nvm use 24
  fi
fi
node -e 'if (+process.versions.node.split(".")[0] < 22) throw Error("Use Node 22.12+ or 24")'
if [[ ! -d ../../primitives/link-import/node_modules ]]; then npm --prefix ../../primitives/link-import ci; fi
for pkg in business ui; do
  if [[ ! -d "../../packages/$pkg/node_modules" ]]; then npm --prefix "../../packages/$pkg" ci; fi
done
npm --prefix ../../packages/business run build
node ../../packages/ui/node_modules/vite/bin/vite.js build --config vite.config.mjs
compose=(docker compose -p wakilku_local_storefront -f compose.yaml)
"${compose[@]}" up -d --wait
endpoint=$("${compose[@]}" port storefront-db 5432)
export DATABASE_URL="postgres://postgres@${endpoint}/wakilku_storefront"
exec node server.mjs
