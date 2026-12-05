#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
# Each database suite creates and removes its own database in this local test cluster.
endpoint=$(docker compose -p wakilku_submission_20261205 -f apps/local-storefront/compose.yaml port storefront-db 5432)
export DATABASE_URL="postgres://postgres@${endpoint}/wakilku_storefront"
export OPENAI_API_KEY=
python="${WAKILKU_PYTHON:-.local/submission/check-env/bin/python}"
if [[ -z "${WAKILKU_PYTHON:-}" ]]; then
  if [[ ! -x "$python" ]]; then python3 -m venv .local/submission/check-env; fi
  "$python" -m pip --disable-pip-version-check install 'jsonschema[format]==4.25.1'
fi
npm --prefix primitives/link-import run typecheck
npm --prefix packages/business run typecheck
npm --prefix packages/business run build
node --test --test-concurrency=3 \
  apps/local-storefront/*.test.mjs apps/telegram/*.test.mjs \
  packages/ai-core/{live,server}/*.test.mjs packages/business/test/*.test.mjs \
  packages/business/integration/*.mjs packages/buyer-agent/*.test.mjs \
  packages/buyer-agent/telegram/*.test.mjs packages/buyer-agent/integration/{postgres,public-http,telegram-cover}.mjs \
  packages/{discovery,marketing,seller-agent}/*.test.mjs packages/marketing/integration/committed.mjs \
  packages/seller-approval/test/*.test.mjs proposal/contracts/catalogue-v1/*.test.mjs
(cd primitives/link-import && node --test test/*.test.mjs)
apps/local-storefront/node_modules/.bin/firebase emulators:exec --project demo-wakilku --only auth \
  --config packages/business/firebase-emulator.json 'node --test packages/business/firebase-test/auth.test.mjs'
node packages/seller-agent/check-language-stress.mjs
node packages/seller-agent/check-language-variants.mjs
"$python" primitives/link-import/sample-db/verify.py
"$python" assets/catalogue-library/validate.py
"$python" agamennon-codex/scripts/validate_contracts.py
