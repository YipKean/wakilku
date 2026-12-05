# Restore rehearsal, 5 December 2026

Completed at 11:41 MYT on Docker Desktop with PostgreSQL 17.12. T1 application source was at 929d309. Docker reported the container healthy and mapped 5432/tcp only to 127.0.0.1:57825. Container name was wakilku-pg-larr2xdw.

The operator ran `ops/postgres/run.sh` and repeated `node "$state/rehearse.mjs" verify`. All assertions passed. The first migration run applied 001–003 on an empty database. The second checked stored checksums. Before simulated seller confirmation the reader saw zero published products.

| Observed in both wakilku_demo and wakilku_restore | Result |
|---|---|
| Businesses / memberships / owned assets | 2 / 3 / 1 |
| Products / drafts / local sessions | 1 / 1 / 0 |
| Migrations / approvals / command results | 3 / 1 / 1 |
| Audit / outbox | 1 / 1 |
| Public shop ID | 00000000-0000-4000-8000-000000000001 |
| Public product ID | 00000000-0000-4000-8000-000000000002 |
| Matcha Cookies at Ah Bakes, fictional | Published MYR 28 per box of ten, private edit MYR 30 |
| Restored data | Every column of every row in the 11 tables matched |

The PostgreSQL authentication rules all specified SCRAM-SHA-256. A wrong reader password failed with SQLSTATE 28P01. The reader could read the public views. Reads of products, drafts and local sessions and table creation failed with 42501. Runtime membership and asset updates, audit and migration deletes, and table creation also failed with 42501. Runtime completed the simulated publish and private edit. Migrator, runtime and reader had no superuser, database-creation, role-creation, replication or RLS-bypass flags.

The custom archive restored successfully in a single transaction. Its SHA-256 was `13a38e8029369faf4a75bd1c67cf98d4ff383b9bbe40ce14ba8356b1ff7ca4b7`. Repeated runs generate new IDs and timestamps.

Separately, the imported contract validator passed with jsonschema format dependencies installed. All six buyer plugin tests passed on Node 24.13.1. The database rehearsal exercised T1 catalogue calls and the transaction-bound seller approval adapter directly. No HTTP authentication, live payment, messaging provider, cloud service or off-host recovery was exercised.
