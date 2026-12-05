import { readFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import { pathToFileURL } from 'node:url'
import { localPool, transaction } from './dist/database.js'
import { fixture, rehearsalProfile } from './dist/seed.js'
import { validate } from './dist/model.js'

export async function cleanRehearsalProfile(pool) {
  const original = JSON.parse(await readFile(new URL('../../agamennon-codex/contracts/fixtures/business.json', import.meta.url), 'utf8'))
  return transaction(pool, async tx => {
    const row = (await tx.query('SELECT data FROM businesses WHERE id=$1 FOR UPDATE', [fixture.businessId])).rows[0]
    const priorCleanup = { ...rehearsalProfile(original), description:'Home bakery in Puchong', revision:2 }
    if (!row || ![original,priorCleanup].some(expected=>isDeepStrictEqual(row.data,expected))) return { changed: false, reason: 'not_exact_original_fixture' }
    const next = { ...rehearsalProfile(row.data), revision: row.data.revision + 1 }
    validate('business', next)
    await tx.query('INSERT INTO rehearsal_profile_history(business_id,revision,data) VALUES($1,$2,$3)', [fixture.businessId,row.data.revision,row.data])
    await tx.query('UPDATE businesses SET data=$2 WHERE id=$1', [fixture.businessId,next])
    return { changed: true, revision: next.revision }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.env.WAKILKU_DEDICATED_REHEARSAL_DB !== 'yes') throw new Error('Confirm dedicated rehearsal DB with WAKILKU_DEDICATED_REHEARSAL_DB=yes')
  const pool = localPool()
  try { console.log(JSON.stringify(await cleanRehearsalProfile(pool))) } finally { await pool.end() }
}
