#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
node -e 'const [major, minor] = process.versions.node.split(".").map(Number); if (major < 24 || (major === 24 && minor < 7)) throw Error("Use Node 24.7 or later")'
for package in primitives/link-import packages/business packages/ui packages/buyer-agent apps/local-storefront; do
  stamp="$package/node_modules/.wakilku-lock"
  current=$(node -e 'const fs=require("node:fs");const c=require("node:crypto");console.log(process.versions.modules+"-"+c.hash("sha256",fs.readFileSync(process.argv[1])))' "$package/package-lock.json")
  if [[ ! -f "$stamp" || "$(<"$stamp")" != "$current" ]]; then
    npm ci --prefix "$package" --prefer-offline --no-audit --no-fund
    echo "$current" > "$stamp"
  fi
done
npm run build --prefix packages/business
(cd apps/local-storefront && node ../../packages/ui/node_modules/vite/bin/vite.js build)

export WAKILKU_STOREFRONT_DB=wakilku_storefront
compose=(docker compose -p wakilku_submission_20261205 -f apps/local-storefront/compose.yaml)
"${compose[@]}" up --wait -d
endpoint=$("${compose[@]}" port storefront-db 5432)
export DATABASE_URL="postgres://postgres@${endpoint}/wakilku_storefront"
exec node ops/submission/services.mjs
