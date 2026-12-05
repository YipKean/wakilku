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
if [[ ! -x node_modules/.bin/firebase ]]; then npm ci; fi
if [[ ! -d ../../primitives/link-import/node_modules ]]; then npm --prefix ../../primitives/link-import ci; fi
for pkg in business ui; do
  if [[ ! -d "../../packages/$pkg/node_modules" || ( "$pkg" == business && ! -d "../../packages/business/node_modules/firebase-admin" ) ]]; then npm --prefix "../../packages/$pkg" ci; fi
done
npm --prefix ../../packages/business run build
output=dist
if [[ "${1:-}" == "--candidate" ]]; then
  export WAKILKU_STOREFRONT_CANDIDATE=1
  output=.local/candidate
fi
node ../../packages/ui/node_modules/vite/bin/vite.js build --config vite.config.mjs --outDir "$output"
compose=(docker compose -p wakilku_local_storefront -f compose.yaml)
"${compose[@]}" up -d --wait
endpoint=$("${compose[@]}" port storefront-db 5432)
export DATABASE_URL="postgres://postgres@${endpoint}/wakilku_storefront"
export FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
if [[ "${WAKILKU_STOREFRONT_CANDIDATE:-}" == 1 ]]; then
  curl --fail --silent --output /dev/null "http://$FIREBASE_AUTH_EMULATOR_HOST/"
  exec node server.mjs
fi
exec node_modules/.bin/firebase emulators:exec --only auth --project demo-wakilku --import emulator "node server.mjs"
