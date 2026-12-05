#!/usr/bin/env bash
set -euo pipefail
umask 077
root=$(cd "$(dirname "$0")/../.." && pwd)
state=$(mktemp -d "${TMPDIR:-/tmp}/wakilku-pg.XXXXXXXX")
state=$(cd "$state" && pwd -P)
name="wakilku-pg-$(basename "$state" | cut -d. -f2 | tr '[:upper:]' '[:lower:]')"
echo "Private rehearsal directory: $state"
echo "$name" > "$state/container"
mkdir "$state/secrets" "$state/packages"
for role in postgres migrator runtime reader; do
  openssl rand -hex 32 > "$state/secrets/$role"
done
# Make builds disposable too. Use the exact checked-out application sources.
for pkg in business seller-approval; do
  mkdir "$state/packages/$pkg"
  (cd "$root/packages/$pkg" && tar --exclude=node_modules --exclude=dist --exclude=.demo -cf - .) |
    tar -C "$state/packages/$pkg" -xf -
done
ln -s "$root/agamennon-codex" "$state/agamennon-codex"
cp "$root/ops/postgres/"{rehearse.mjs,grants.sql} "$state/"
(cd "$state/packages/business" && npm ci --no-audit --no-fund && npm run build)
image=postgres@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9
docker run -d --name "$name" -p 127.0.0.1::5432 \
  --mount "type=bind,source=$state/secrets/postgres,target=/run/bootstrap,readonly" \
  -e POSTGRES_PASSWORD_FILE=/run/bootstrap -e POSTGRES_HOST_AUTH_METHOD=scram-sha-256 \
  -e 'POSTGRES_INITDB_ARGS=--auth-local=scram-sha-256 --auth-host=scram-sha-256' \
  --health-cmd='pg_isready -h 127.0.0.1 -U postgres -d postgres' \
  --health-interval=2s --health-timeout=2s --health-retries=15 \
  "$image" >/dev/null
for ((i=0;i<60;i++)); do
  [[ $(docker inspect -f '{{.State.Health.Status}}' "$name") == healthy ]] && break
  sleep 1
done
[[ $(docker inspect -f '{{.State.Health.Status}}' "$name") == healthy ]]
docker port "$name" 5432/tcp > "$state/endpoint"
node "$state/rehearse.mjs" setup
# Stream the password file into the container without exposing it in docker inspect or argv.
docker exec -i "$name" sh -c 'umask 077; cat > /tmp/wakilku.pgpass' < "$state/migrator.pgpass"
pgtool() { docker exec -i -e PGPASSFILE=/tmp/wakilku.pgpass "$name" "$@" -h 127.0.0.1 -U migrator; }
pgtool pg_dump -Fc -d wakilku_demo > "$state/demo.dump"
pgtool pg_restore --single-transaction --exit-on-error -d wakilku_restore < "$state/demo.dump"
docker exec "$name" rm /tmp/wakilku.pgpass
node "$state/rehearse.mjs" verify
echo "Healthy demo at $(cat "$state/endpoint")"
