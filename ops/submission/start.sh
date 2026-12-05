#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
pid_file=.local/submission/supervisor.pid
pid=""
if [[ -f "$pid_file" ]]; then
  candidate=$(<"$pid_file")
  if [[ "$candidate" =~ ^[1-9][0-9]*$ ]]; then
    command=$(ps -p "$candidate" -o command= || true)
    if [[ "$command" == *" $PWD/ops/submission/services.mjs" ]]; then pid="$candidate"; fi
  fi
fi
if [[ -n "$pid" && ( $# == 0 || "${1:-}" == background ) ]]; then
  echo "This checkout is already serving http://127.0.0.1:4317/"
  exit 0
fi
if [[ "${1:-}" == background ]]; then
  exec python3 - <<'PY'
import subprocess
import time
from pathlib import Path

root = Path.cwd()
state = root / ".local" / "submission"
state.mkdir(parents=True, exist_ok=True)
log_path = state / "launch.log"
pid_path = state / "supervisor.pid"
with log_path.open("ab") as log:
    launcher = subprocess.Popen(
        ["/bin/bash", str(root / "ops/submission/start.sh")],
        stdin=subprocess.DEVNULL, stdout=log, stderr=log, start_new_session=True,
    )
    while launcher.poll() is None:
        if pid_path.is_file() and pid_path.read_text().strip() == str(launcher.pid):
            print("WakilKu is ready at http://127.0.0.1:4317/")
            break
        time.sleep(0.25)
    else:
        raise SystemExit(f"Startup failed. See {log_path}")
PY
fi
if [[ "${1:-}" == stop ]]; then
  if [[ -z "$pid" ]]; then echo "This checkout has no running submission supervisor."; exit 0; fi
  kill -TERM "$pid"
  for ((i=0;i<100;i++)); do
    if [[ ! -e "$pid_file" ]]; then echo "Submission services stopped. PostgreSQL data retained."; exit 0; fi
    sleep 0.1
  done
  echo "Shutdown is still in progress. Check .local/submission/*.log." >&2; exit 1
fi
[[ $# == 0 ]] || { echo "Usage: $0 [background|stop]" >&2; exit 2; }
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
exec node "$PWD/ops/submission/services.mjs"
