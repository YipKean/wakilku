// Copied beside the disposable build by run.sh.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash, createHmac, pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto'
import { Pool, migrate } from './packages/business/dist/database.js'
import { seed, fixture } from './packages/business/dist/seed.js'
import { Catalogue } from './packages/business/dist/catalogue.js'
import { catalogueApprovals } from './packages/seller-approval/approvals.mjs'

const dir = new URL('./', import.meta.url)
const read = path => readFileSync(new URL(path, dir), 'utf8').trim()
const endpoint = read('endpoint')
assert.match(endpoint, /^127\.0\.0\.1:\d+$/)
const port = Number(endpoint.split(':')[1])
const pools = []
function connect(user, database, password = read('secrets/' + user)) {
  const pool = new Pool({ host: '127.0.0.1', port, database, user, password })
  pools.push(pool)
  return pool
}

// Send only a SCRAM verifier in role DDL.
function verifier(password) {
  const salt = randomBytes(16)
  const key = pbkdf2Sync(password, salt, 4096, 32, 'sha256')
  const hmac = label => createHmac('sha256', key).update(label).digest()
  const stored = createHash('sha256').update(hmac('Client Key')).digest('base64')
  return `SCRAM-SHA-256$4096:${salt.toString('base64')}$${stored}:${hmac('Server Key').toString('base64')}`
}

const databases = ['wakilku_demo', 'wakilku_restore']
const { businessId, productId, sellerId } = fixture
async function setup() {
  const admin = connect('postgres', 'postgres')
  for (const role of ['migrator', 'runtime', 'reader']) {
    const password = read('secrets/' + role)
    await admin.query(`CREATE ROLE ${role} LOGIN PASSWORD '${verifier(password)}'`)
    writeFileSync(new URL(role + '.url', dir), `postgresql://${role}:${password}@${endpoint}/wakilku_demo\n`, { mode: 0o600 })
  }
  writeFileSync(new URL('migrator.pgpass', dir), `127.0.0.1:5432:*:migrator:${read('secrets/migrator')}\n`, {mode: 0o600})
  for (const db of ['postgres','template1']) await admin.query(`REVOKE ALL ON DATABASE ${db} FROM PUBLIC`)
  for (const db of databases) {
    await admin.query(`CREATE DATABASE ${db} OWNER migrator TEMPLATE template0`)
    await admin.query(`REVOKE ALL ON DATABASE ${db} FROM PUBLIC`)
    await admin.query(`GRANT CONNECT ON DATABASE ${db} TO runtime, reader`)
  }
  const owner = connect('migrator', databases[0])
  await migrate(owner)
  await migrate(owner)
  await seed(owner)
  await owner.query(read('grants.sql'))
  const reader = connect('reader', databases[0])
  assert.equal((await reader.query('SELECT * FROM published_catalogue')).rowCount, 0)
  const runtime = connect('runtime', databases[0])
  const service = new Catalogue(runtime, catalogueApprovals)
  const context = { actorId: sellerId, businessId }
  const review = await service.prepareConfirmation(context, productId, 'publish', 1, 1)
  await service.confirm(context, { productId, action: 'publish', expectedRevision: 1, draftRevision: 1,
    approvalId: review.approvalId, idempotencyKey: 'ops-fictional-publish', requestId: randomUUID() })
  const {name, description, category, currency, unit, quantity_per_unit, media, tags, availability} = review.fields
  await service.saveDraft(context, productId, 1, {name, description, category, currency, unit,
    quantity_per_unit, media, tags, availability, price_minor: 3000})
  console.log('Migrated twice, seeded, verified empty buyer view, simulated seller confirmation and private edit.')
}

async function verify() {
  const admin = connect('postgres', 'postgres')
  const methods = (await admin.query('SELECT DISTINCT auth_method FROM pg_hba_file_rules')).rows
  assert.deepEqual(methods, [{auth_method:'scram-sha-256'}])
  await assert.rejects(connect('reader', databases[0], 'incorrect').query('SELECT 1'), {code:'28P01'})
  const elevated = await admin.query(`SELECT rolname FROM pg_roles
    WHERE rolname IN ('migrator','runtime','reader') AND
      (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)`)
  assert.equal(elevated.rowCount, 0)
  const expected = {businesses:2, memberships:3, owned_assets:1, products:1, product_drafts:1,
    command_results:1, catalogue_audit:1, catalogue_outbox:1, catalogue_migrations:3,
    catalogue_approvals:1, local_demo_sessions:0}
  const snapshots = []
  for (const db of databases) {
    const owner = connect('migrator', db)
    const reader = connect('reader', db)
    const runtime = connect('runtime', db)
    const snapshot = {}
    for (const [table,count] of Object.entries(expected)) {
      const { rows } = await owner.query(`SELECT to_jsonb(t) AS record FROM ${table} t ORDER BY to_jsonb(t)`)
      assert.equal(rows.length, count, table)
      snapshot[table] = rows
    }
    snapshots.push(snapshot)
    const { rows } = await reader.query("SELECT product_id,business_id,product->>'price_minor' AS sen FROM published_catalogue")
    assert.deepEqual(rows, [{product_id:productId, business_id:businessId, sen:'2800'}])
    const publicSnapshot = await new Catalogue(reader, catalogueApprovals).readPublished(businessId)
    assert.equal(publicSnapshot.businesses.length, 1)
    assert.equal(publicSnapshot.products.length, 1)
    assert.equal(publicSnapshot.products[0].quantity_per_unit, 10)
    assert.equal(publicSnapshot.products[0].currency, 'MYR')
    assert.equal(publicSnapshot.products[0].unit, 'box')
    assert.equal(snapshot.product_drafts[0].record.data.price_minor, 3000)
    for (const sql of ['SELECT * FROM product_drafts','SELECT * FROM products','SELECT * FROM local_demo_sessions','CREATE TABLE forbidden(id int)'])
      await assert.rejects(reader.query(sql), {code:'42501'})
    for (const sql of ['UPDATE memberships SET actor_id=actor_id','UPDATE owned_assets SET id=id',
      'DELETE FROM catalogue_audit','CREATE TABLE forbidden(id int)','DELETE FROM catalogue_migrations'])
      await assert.rejects(runtime.query(sql), {code:'42501'})
    console.log(db, JSON.stringify(expected), JSON.stringify(rows))
  }
  assert.deepEqual(...snapshots)
  console.log('All table contents matched. SCRAM, wrong-password rejection and role denials passed.')
}

try {
  if (process.argv[2] === 'setup') await setup()
  else if (process.argv[2] === 'verify') await verify()
  else throw new Error('Expected setup or verify')
} finally { await Promise.all(pools.map(pool => pool.end())) }
