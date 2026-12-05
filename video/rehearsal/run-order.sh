#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
# An ephemeral database, random loopback port, and no host mounts or persistent volumes.
password=$(openssl rand -hex 24)
container=$(docker run --rm -d --pull=never --tmpfs /var/lib/postgresql/data -p 127.0.0.1::5432 -e "POSTGRES_PASSWORD=$password" -e POSTGRES_DB=wakilku_storefront postgres:17-alpine)
trap 'docker stop "$container" >/dev/null' EXIT
for i in {1..60}; do
  if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi
  sleep 0.3
done
port=$(docker port "$container" 5432/tcp | sed 's/127.0.0.1://')
export DATABASE_URL="postgres://postgres:$password@127.0.0.1:$port/wakilku_storefront"
node video/rehearsal/order-demo.mjs
