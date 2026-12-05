# Local PostgreSQL rehearsal

From the repository root, run `ops/postgres/run.sh` with Bash, Docker Desktop, OpenSSL, Node 22+ and npm. Each run creates a fresh container, an anonymous data volume, an available IPv4 loopback port and a private temporary directory. The image is pinned by digest. The script builds a temporary copy of T1's checked-out source using its lockfile. It can download the image and npm dependencies.

Keep the printed directory path. It holds role credentials, the custom-format dump and the build used for this run. Set `state` to that path for the commands below. Avoid shell tracing. Load only the role file for the process you are starting. For example, a buyer adapter in PostgreSQL mode takes `DATABASE_URL="$(cat "$state/reader.url")"` in its environment.

| Login | Purpose |
|---|---|
| postgres | Bootstrap the disposable cluster and inspect authentication rules. |
| migrator | Own the two databases, apply T1 migrations, seed, grant access, dump and restore. |
| runtime | Execute T1 catalogue operations and read session records. Session creation stays with the operator. |
| reader | Read the two public catalogue views. |

The database uses SCRAM for both socket and TCP logins. Docker publishes only to host loopback. Treat Docker daemon access and the local operator account as trusted. The reader sees published shops across the demo catalogue. T1 authenticates the actor and checks seller membership in the application. A shared runtime login does not isolate sellers from one another at the SQL level.

## Rehearsal sequence

1. Create the roles and two empty databases. Revoke public database access. Give the application roles connect access without database creation or temporary-table privileges.
2. Run T1's migration entry point twice and seed Ah Bakes using its validated fictional fixtures. Apply the grants after migration. T1 uses row locks on memberships and owned assets. The two statement triggers in grants.sql allow the runtime's locking reads and reject its direct updates.
3. Check that the pending product is absent from the buyer view. Simulate a seller reviewing and confirming the product through T1's catalogue and the seller approval adapter. Save a subsequent private price change through the same runtime role.
4. Stream a custom-format pg_dump as migrator to the private directory. Restore it with pg_restore in one transaction to wakilku_restore on the same cluster. The destination database and cluster roles must already exist. The archive preserves table ownership, triggers and grants.
5. Compare every row of all 11 tables, read the public projection as reader, and exercise denied operations on both copies. The verify command expects a quiescent rehearsal at the original checkpoint. A subsequent demo write can legitimately change the result.

```bash
docker inspect --format '{{.State.Health.Status}} {{json .NetworkSettings.Ports}}' "$(cat "$state/container")"
node "$state/rehearse.mjs" verify
```

When the rehearsal is over, remove its container and anonymous volume with `docker rm -fv "$(cat "$state/container")"`. Delete the corresponding private temporary directory when the dump and credentials are no longer needed. If setup stops partway, use the printed path for cleanup. Start a new run for a new checkpoint.

## Production handoff

Before hosting customer data, T1 and infrastructure owners need a private network with certificate-verified TLS, managed credentials and rotation, reviewed service and tenant authorization, and a restricted migration pipeline. Provision cluster roles independently for recovery. Place encrypted backups and WAL archives off-host with retention controls, then rehearse point-in-time recovery on a fresh cluster against agreed recovery objectives. Establish patching, capacity monitoring, replication/failover and alert ownership. The local SQL checks exercise the backup format and application grants. They do not establish availability after host loss.
