#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if ! node -e 'const [major,minor]=process.versions.node.split(".").map(Number);process.exit(major>24 || major===24 && minor>=7 ? 0 : 1)'; then
  if [[ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]]; then
    source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
    nvm use 24
  fi
fi
node -e 'const [major,minor]=process.versions.node.split(".").map(Number);if(major < 24 || major === 24 && minor < 7) throw Error("Use Node 24.7+ for the seller assistant")'
if [[ ! -x node_modules/.bin/firebase ]]; then npm ci; fi
if [[ ! -d ../../primitives/link-import/node_modules ]]; then npm --prefix ../../primitives/link-import ci; fi
for pkg in business ui; do
  if [[ ! -d "../../packages/$pkg/node_modules" || ( "$pkg" == business && ! -d "../../packages/business/node_modules/firebase-admin" ) ]]; then npm --prefix "../../packages/$pkg" ci; fi
done
npm --prefix ../../packages/business run build
output=dist
project=wakilku_local_storefront
export WAKILKU_STOREFRONT_DB=wakilku_storefront
if [[ "${1:-}" == "--candidate" ]]; then
  export WAKILKU_STOREFRONT_CANDIDATE=1
  output=.local/candidate
elif [[ "${1:-}" == "--onboarding" || "${1:-}" == "--onboarding-proof" ]]; then
  export WAKILKU_STOREFRONT_ONBOARDING=1
  export WAKILKU_STOREFRONT_DB=wakilku_onboarding
  project=wakilku_seller_onboarding
  output=.local/onboarding
  if [[ "$1" == "--onboarding-proof" ]]; then
    export WAKILKU_ONBOARDING_PROOF=1
    export WAKILKU_STOREFRONT_DB=wakilku_onboarding_proof
    output=.local/onboarding-proof
    project=wakilku_seller_onboarding_proof
  fi
fi
node ../../packages/ui/node_modules/vite/bin/vite.js build --config vite.config.mjs --outDir "$output"
compose=(docker compose -p "$project" -f compose.yaml)
"${compose[@]}" up -d --wait
endpoint=$("${compose[@]}" port storefront-db 5432)
export DATABASE_URL="postgres://postgres@${endpoint}/${WAKILKU_STOREFRONT_DB}"
export FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
if [[ "$output" != dist ]]; then
  curl --fail --silent --output /dev/null "http://$FIREBASE_AUTH_EMULATOR_HOST/"
  exec node server.mjs
fi
exec node_modules/.bin/firebase emulators:exec --only auth --project demo-wakilku --import emulator "node server.mjs"
