import pg from 'pg'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
export const { Pool } = pg
export async function transaction<T>(pool: pg.Pool, run: (tx: pg.PoolClient) => Promise<T>): Promise<T> {
  const tx = await pool.connect()
  try { await tx.query('BEGIN'); const result = await run(tx); await tx.query('COMMIT'); return result }
  catch (error) { await tx.query('ROLLBACK'); throw error }
  finally { tx.release() }
}
export async function migrate(pool: pg.Pool) {
  const sql = await readFile(new URL('../migrations/001_catalogue.sql', import.meta.url), 'utf8')
  const checksum = createHash('sha256').update(sql).digest('hex')
  await transaction(pool, async tx => {
    await tx.query("SELECT pg_advisory_xact_lock(47119001)")
    await tx.query('CREATE TABLE IF NOT EXISTS catalogue_migrations (version integer PRIMARY KEY, checksum text NOT NULL)')
    const result = await tx.query('SELECT checksum FROM catalogue_migrations WHERE version=1')
    if (result.rows.length) {
      if (result.rows[0].checksum !== checksum) throw new Error('migration_checksum_mismatch')
      return
    }
    await tx.query(sql)
    await tx.query('INSERT INTO catalogue_migrations VALUES(1,$1)', [checksum])
  })
}
export function localPool(): pg.Pool {
  const raw = process.env.DATABASE_URL
  if (!raw) throw new Error('Set DATABASE_URL to the disposable local database')
  const url = new URL(raw)
  if (!['localhost','127.0.0.1','[::1]'].includes(url.hostname) || !url.pathname.startsWith('/wakilku_'))
    throw new Error('Local commands require localhost and a wakilku_ database')
  return new Pool({ connectionString: raw })
}
