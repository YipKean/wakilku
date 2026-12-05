import { readFile, writeFile } from 'node:fs/promises'
import { createHash, randomBytes } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { localPool } from './dist/database.js'
import { DomainError, schemaValidator } from './dist/model.js'
import { SessionError, tokenHash } from './local-session.mjs'

const price = { type:'integer', minimum:0, maximum:Number.MAX_SAFE_INTEGER }
const text = { type:'string', minLength:1, maxLength:2048 }
const validObservation = schemaValidator({
  type:'object', additionalProperties:false,
  required:['storefront_name','storefront_url','locality_as_listed','source_checked_on','evidence_kind','wakilku_seller_confirmation','currency','products'],
  properties:{
    storefront_name:{const:'Lavaa Homemade Cookies'}, storefront_url:{const:'https://lavaahomemadecookies.com/'},
    locality_as_listed:text, source_checked_on:{type:'string',format:'date'},
    evidence_kind:{const:'public_storefront_observation'}, wakilku_seller_confirmation:{type:'null'}, currency:{const:'MYR'},
    products:{type:'array',minItems:1,maxItems:20,items:{
      type:'object',additionalProperties:false,required:['name','source_url','source_unit'],
      properties:{name:text,source_url:{type:'string',pattern:'^https://take\\.app/lavaahomemadecookies/p/[a-z0-9]+$'},source_unit:text,price_minor:price,
        variants:{type:'array',minItems:1,maxItems:20,items:{type:'object',additionalProperties:false,required:['name','price_minor'],properties:{name:text,price_minor:price}}}},
      oneOf:[{required:['price_minor'],not:{required:['variants']}},{required:['variants'],not:{required:['price_minor']}}]
    }}
  }
})

export async function loadLavaaObservation(pool) {
  const raw = await readFile(new URL('../../assets/catalogue-library/seller-sources/lavaa.json',import.meta.url),'utf8')
  const observation = JSON.parse(raw)
  if (!validObservation(observation)) throw new DomainError('invalid_source_observation')
  const sha = createHash('sha256').update(raw).digest('hex')
  await pool.query('INSERT INTO source_observations(dataset_id,source_sha256,observation) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',['lavaa',sha,observation])
  const row = (await pool.query('SELECT source_sha256 FROM source_observations WHERE dataset_id=$1',['lavaa'])).rows[0]
  if (row.source_sha256 !== sha) throw new DomainError('source_revision_conflict')
  return {dataset_id:'lavaa',source_sha256:sha}
}

export async function provisionObservationSession(pool, datasetId='lavaa') {
  if (datasetId !== 'lavaa') throw new DomainError('unsupported_source')
  const token = randomBytes(32).toString('hex')
  await pool.query("INSERT INTO source_observation_sessions(token_hash,dataset_id,expires_at) VALUES($1,$2,clock_timestamp()+interval '1 hour')",[tokenHash(token),datasetId])
  return token
}

export async function readSourceObservation(pool, authorization, datasetId) {
  const match = typeof authorization === 'string' && /^Bearer ([a-f0-9]{64})$/.exec(authorization)
  if (!match) throw new SessionError('unauthenticated')
  const result = await pool.query(`SELECT o.dataset_id,o.source_sha256,o.observation
    FROM source_observation_sessions s JOIN source_observations o USING(dataset_id)
    WHERE s.token_hash=$1 AND s.dataset_id=$2 AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp()`,[tokenHash(match[1]),datasetId])
  if (!result.rows.length) throw new SessionError('unauthenticated')
  const row = result.rows[0]
  if (!validObservation(row.observation)) throw new Error('invalid_stored_observation')
  return {dataset_id:row.dataset_id,visibility:'private_observation',source_sha256:row.source_sha256,observation:row.observation}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.env.WAKILKU_DEDICATED_REHEARSAL_DB !== 'yes') throw new Error('Set WAKILKU_DEDICATED_REHEARSAL_DB=yes for the dedicated local DB')
  const pool = localPool()
  try {
    const [action,file] = process.argv.slice(2)
    if (action === 'load') console.log(JSON.stringify(await loadLavaaObservation(pool)))
    else if (action === 'session' && file) {
      const token = await provisionObservationSession(pool)
      await writeFile(file,`header = "Authorization: Bearer ${token}"\n`,{mode:0o600,flag:'wx'})
      console.log('Observation-only session saved; expires in one hour.')
    } else throw new Error('Use load or session /absolute/file.curl')
  } finally {await pool.end()}
}
