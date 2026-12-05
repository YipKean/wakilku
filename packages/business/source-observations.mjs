import { readFile, writeFile } from 'node:fs/promises'
import { createHash, randomBytes } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { localPool, transaction } from './dist/database.js'
import {safeExternalUrl,parseLinks,exact} from './profile-links.mjs'
import { DomainError, schemaValidator } from './dist/model.js'
import { SessionError, tokenHash } from './local-session.mjs'

const price = { type:'integer', minimum:0, maximum:Number.MAX_SAFE_INTEGER }
const text = { type:'string', minLength:1, maxLength:2048 }
const validObservation = schemaValidator({
  type:'object', additionalProperties:false,
  required:['storefront_name','storefront_url','locality_as_listed','source_checked_on','evidence_kind','wakilku_seller_confirmation','currency','products'],
  properties:{
    storefront_name:text, storefront_url:text,
    locality_as_listed:{anyOf:[text,{type:'null'}]}, source_checked_on:{type:'string',format:'date'},
    evidence_kind:{const:'public_storefront_observation'}, wakilku_seller_confirmation:{type:'null'}, currency:{const:'MYR'},
    products:{type:'array',minItems:1,maxItems:20,items:{
      type:'object',additionalProperties:false,required:['name','source_url','source_unit'],
      properties:{name:text,source_url:text,source_unit:{anyOf:[text,{type:'null'}]},price_minor:price,
        variants:{type:'array',minItems:1,maxItems:20,items:{type:'object',additionalProperties:false,required:['name','price_minor'],properties:{name:text,price_minor:price}}}},
      oneOf:[{required:['price_minor'],not:{required:['variants']}},{required:['variants'],not:{required:['price_minor']}}]
    }}
  }
})

function validateObservation(observation) {
  if(!validObservation(observation)||!safeExternalUrl(observation.storefront_url)
    ||observation.products.some(product=>!safeExternalUrl(product.source_url))) throw new DomainError('invalid_source_observation')
}
const validDatasetId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)

export async function loadObservationRecords(pool,records) {
  if(!Array.isArray(records)||!records.length||records.length>100) throw new DomainError('invalid_source_directory')
  const ids=new Set(),urls=new Set()
  for(const record of records) {
    if(!record||Object.keys(record).sort().join(',')!=='dataset_id,observation'||!validDatasetId(record.dataset_id)||ids.has(record.dataset_id))
      throw new DomainError('invalid_source_directory')
    validateObservation(record.observation)
    const url=new URL(record.observation.storefront_url);url.hash='';url.search=''
    const key=url.href.replace(/\/$/,'')
    if(urls.has(key)) throw new DomainError('duplicate_storefront')
    ids.add(record.dataset_id);urls.add(key)
  }
  await transaction(pool,async tx=>{
    for(const {dataset_id,observation} of records) {
      const sha=createHash('sha256').update(JSON.stringify(observation)).digest('hex')
      await tx.query('INSERT INTO source_observations(dataset_id,source_sha256,observation) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[dataset_id,sha,observation])
      const row=(await tx.query('SELECT observation FROM source_observations WHERE dataset_id=$1',[dataset_id])).rows[0]
      // PostgreSQL JSON equality avoids whitespace/key-order changes becoming revisions.
      const same=await tx.query('SELECT $1::jsonb=$2::jsonb AS same',[row.observation,observation])
      if(!same.rows[0].same) throw new DomainError('source_revision_conflict')
    }
  })
  return {datasetIds:[...ids].sort(),count:ids.size}
}

export async function loadSourceDirectory(pool) {
  const batches=await Promise.all(['food-stores','retail-stores'].map(async name=>JSON.parse(await readFile(new URL(`../../assets/catalogue-library/seller-sources/${name}.json`,import.meta.url),'utf8'))))
  await loadLavaaObservation(pool)
  const lavaa=JSON.parse(await readFile(new URL('../../assets/catalogue-library/seller-sources/lavaa.json',import.meta.url),'utf8'))
  return loadObservationRecords(pool,[...batches.flat(),{dataset_id:'lavaa',observation:lavaa}])
}

export async function loadObservationLinkRecords(pool,records) {
  if(!Array.isArray(records)||records.length>100) throw new DomainError('invalid_source_links')
  const ids=new Set()
  for(const record of records) {
    exact(record,['dataset_id','source_url','links'])
    if(!validDatasetId(record.dataset_id)||ids.has(record.dataset_id)||!safeExternalUrl(record.source_url)) throw new DomainError('invalid_source_links')
    parseLinks(record.links);ids.add(record.dataset_id)
  }
  await transaction(pool,async tx=>{
    for(const record of records) {
      const observed=(await tx.query('SELECT observation FROM source_observations WHERE dataset_id=$1',[record.dataset_id])).rows[0]
      if(!observed) throw new DomainError('not_found')
      const host=url=>new URL(url).hostname.replace(/^www\./,'').replace(/\.$/,'')
      const sourceHost=host(record.source_url),storeHost=host(observed.observation.storefront_url)
      if(sourceHost!==storeHost&&!sourceHost.endsWith('.'+storeHost)&&!storeHost.endsWith('.'+sourceHost)) throw new DomainError('source_origin_mismatch')
      const sha=createHash('sha256').update(JSON.stringify(record)).digest('hex')
      await tx.query('INSERT INTO source_observation_links VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[record.dataset_id,record.source_url,JSON.stringify(record.links),sha])
      const row=(await tx.query('SELECT source_sha256 FROM source_observation_links WHERE dataset_id=$1',[record.dataset_id])).rows[0]
      if(row.source_sha256!==sha) throw new DomainError('source_revision_conflict')
    }
  })
  return {datasetIds:[...ids].sort(),linkCount:records.reduce((sum,row)=>sum+row.links.length,0)}
}
export async function loadSourceLinks(pool) {
  const batches=await Promise.all(['food-links','retail-links'].map(async name=>JSON.parse(await readFile(new URL(`../../assets/catalogue-library/seller-sources/${name}.json`,import.meta.url),'utf8'))))
  return loadObservationLinkRecords(pool,batches.flat())
}

export async function loadLavaaObservation(pool) {
  const raw = await readFile(new URL('../../assets/catalogue-library/seller-sources/lavaa.json',import.meta.url),'utf8')
  const observation = JSON.parse(raw)
  validateObservation(observation)
  const sha = createHash('sha256').update(raw).digest('hex')
  await pool.query('INSERT INTO source_observations(dataset_id,source_sha256,observation) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',['lavaa',sha,observation])
  const row = (await pool.query('SELECT source_sha256 FROM source_observations WHERE dataset_id=$1',['lavaa'])).rows[0]
  if (row.source_sha256 !== sha) throw new DomainError('source_revision_conflict')
  return {dataset_id:'lavaa',source_sha256:sha}
}

export async function provisionObservationSession(pool, datasetId='lavaa') {
  if (!validDatasetId(datasetId)) throw new DomainError('unsupported_source')
  const token = randomBytes(32).toString('hex')
  await pool.query("INSERT INTO source_observation_sessions(token_hash,dataset_id,expires_at) VALUES($1,$2,clock_timestamp()+interval '1 hour')",[tokenHash(token),datasetId])
  return token
}

export async function provisionObservationDirectorySession(pool,datasetIds) {
  if(!Array.isArray(datasetIds)||!datasetIds.length||datasetIds.length>100||datasetIds.some(id=>!validDatasetId(id))||new Set(datasetIds).size!==datasetIds.length)
    throw new DomainError('invalid_observation_scope')
  return transaction(pool,async tx=>{
    const token=await provisionObservationSession(tx,datasetIds[0])
    for(const id of datasetIds) await tx.query('INSERT INTO source_observation_grants VALUES($1,$2)',[tokenHash(token),id])
    return token
  })
}
function bearerHash(authorization) {
  const match=typeof authorization==='string'&&/^Bearer ([a-f0-9]{64})$/.exec(authorization)
  if(!match) throw new SessionError('unauthenticated')
  return tokenHash(match[1])
}
export async function readSourceDirectory(pool,authorization) {
  const hash=bearerHash(authorization)
  const result=await pool.query(`SELECT o.dataset_id,o.observation FROM source_observation_sessions s
    JOIN source_observations o ON (o.dataset_id=s.dataset_id OR EXISTS (SELECT 1 FROM source_observation_grants g WHERE g.token_hash=s.token_hash AND g.dataset_id=o.dataset_id))
    WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() ORDER BY o.dataset_id`,[hash])
  if(!result.rows.length) throw new SessionError('unauthenticated')
  const stores=result.rows.map(({dataset_id,observation})=>{
    validateObservation(observation)
    const {storefront_name,storefront_url,locality_as_listed,source_checked_on}=observation
    return {dataset_id,storefront_name,storefront_url,locality_as_listed,source_checked_on,product_count:observation.products.length}
  })
  return {visibility:'private_observation',stores}
}

export async function readSourceObservation(pool, authorization, datasetId) {
  const match = typeof authorization === 'string' && /^Bearer ([a-f0-9]{64})$/.exec(authorization)
  if (!match) throw new SessionError('unauthenticated')
  const result = await pool.query(`SELECT o.dataset_id,o.source_sha256,o.observation,
    l.source_url AS links_source_url,l.links AS evidence_links,l.source_sha256 AS links_sha256
    FROM source_observation_sessions s JOIN source_observations o ON (o.dataset_id=s.dataset_id OR EXISTS
      (SELECT 1 FROM source_observation_grants g WHERE g.token_hash=s.token_hash AND g.dataset_id=o.dataset_id))
    LEFT JOIN source_observation_links l ON l.dataset_id=o.dataset_id
    WHERE s.token_hash=$1 AND o.dataset_id=$2 AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp()`,[tokenHash(match[1]),datasetId])
  if (!result.rows.length) throw new SessionError('unauthenticated')
  const row = result.rows[0]
  validateObservation(row.observation)
  if(row.evidence_links) {parseLinks(row.evidence_links);if(!safeExternalUrl(row.links_source_url)) throw new Error('invalid_stored_source_links')}
  return {dataset_id:row.dataset_id,visibility:'private_observation',source_sha256:row.source_sha256,observation:row.observation,
    ...(row.evidence_links?{evidence_links:{source_url:row.links_source_url,links:row.evidence_links,source_sha256:row.links_sha256}}:{})}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.env.WAKILKU_DEDICATED_REHEARSAL_DB !== 'yes') throw new Error('Set WAKILKU_DEDICATED_REHEARSAL_DB=yes for the dedicated local DB')
  const pool = localPool()
  try {
    const [action,file] = process.argv.slice(2)
    if (action === 'load') console.log(JSON.stringify(await loadLavaaObservation(pool)))
    else if (action === 'load-directory') console.log(JSON.stringify(await loadSourceDirectory(pool)))
    else if (action === 'load-links') console.log(JSON.stringify(await loadSourceLinks(pool)))
    else if (action === 'session' && file) {
      const token = await provisionObservationSession(pool)
      await writeFile(file,`header = "Authorization: Bearer ${token}"\n`,{mode:0o600,flag:'wx'})
      console.log('Observation-only session saved; expires in one hour.')
    } else throw new Error('Use load or session /absolute/file.curl')
  } finally {await pool.end()}
}
