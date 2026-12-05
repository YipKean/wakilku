import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Pool, localPool, migrate, transaction } from '../../business/dist/database.js'
import { Catalogue } from '../../business/dist/catalogue.js'
import { fixture, seed } from '../../business/dist/seed.js'
import { catalogueApprovals } from '../approvals.mjs'
import { sellerConfirmation } from '../seller-confirmation.mjs'

const seller = { actorId: fixture.sellerId, businessId: fixture.businessId }
const draft = { productId: fixture.productId, action: 'publish', expectedRevision: 1, draftRevision: 1 }

async function isolated(run) {
  const admin = localPool()
  const name = 'wakilku_approval_' + randomUUID().replaceAll('-', '')
  const url = new URL(process.env.DATABASE_URL)
  url.pathname = '/' + name
  try {
    await admin.query(`CREATE DATABASE "${name}"`)
    const pool = new Pool({ connectionString: url.href })
    try {
      await migrate(pool)
      await seed(pool)
      await pool.query(await readFile(new URL('../proposals/catalogue-approvals.sql', import.meta.url), 'utf8'))
      await run(pool, sellerConfirmation(pool, async () => seller))
    } finally {
      await pool.end()
      await admin.query(`DROP DATABASE "${name}"`)
    }
  } finally {
    await admin.end()
  }
}
function command({ approvalId }) {
  return { ...draft, approvalId, idempotencyKey: randomUUID(), requestId: randomUUID() }
}

test('trusted session and database membership control preparation and confirmation', () => isolated(async (pool, service) => {
  const card = await service.prepare(draft)
  const cmd = command(card)
  const claims = { ...seller, role: 'seller' }
  for (const [context, error] of [
    [{ ...seller, actorId: fixture.buyerId }, /forbidden/],
    [{ actorId: fixture.otherSellerId, businessId: fixture.otherBusinessId }, /not_found/]
  ]) {
    const caller = sellerConfirmation(pool, async () => context)
    await assert.rejects(caller.prepare({ ...draft, ...claims }), error)
    await assert.rejects(caller.confirm({ ...cmd, ...claims }), error)
  }
  await pool.query("INSERT INTO memberships VALUES ($1,$2,'seller')", [fixture.otherSellerId, fixture.businessId])
  const colleague = sellerConfirmation(pool, async () => ({ ...seller, actorId: fixture.otherSellerId }))
  await assert.rejects(colleague.confirm({ ...cmd, ...claims }), /invalid_or_expired_approval/)
  const result = await service.confirm(cmd)
  assert.equal(result.status, 'published')
  assert.deepEqual(await service.confirm(cmd), result)
  const withdraw = { ...draft, action: 'withdraw', expectedRevision: result.revision }
  const withdrawal = await service.prepare(withdraw)
  assert.equal((await service.confirm({ ...command(withdrawal), ...withdraw })).status, 'unpublished')
}))

test('expired challenge and changed draft require a new review', () => isolated(async (pool, service) => {
  const expired = await service.prepare(draft)
  assert.ok(Number.isFinite(Date.parse(expired.expiresAt)))
  await pool.query("UPDATE catalogue_approvals SET expires_at = clock_timestamp() - interval '1 second' WHERE id=$1", [expired.approvalId])
  await assert.rejects(service.confirm(command(expired)), /invalid_or_expired_approval/)
  const stale = command(await service.prepare(draft))
  const catalogue = new Catalogue(pool, catalogueApprovals)
  const { data } = await catalogue.getDraft(seller, draft.productId)
  const editable = ['name', 'description', 'category', 'price_minor', 'currency', 'unit',
    'quantity_per_unit', 'media', 'tags', 'availability']
  const fields = Object.fromEntries(editable.map(key => [key, data[key]]))
  await catalogue.saveDraft(seller, draft.productId, 1, { ...fields, price_minor: 2900 })
  await assert.rejects(service.confirm(stale), /revision_conflict/)
  await assert.rejects(service.confirm({ ...stale, draftRevision: 2 }), /invalid_or_expired_approval/)
}))

test('all seven binding fields match and racing consumers have one winner', () => isolated(async (pool, service) => {
  const { approvalId, fields, expiresAt, ...binding } = await service.prepare(draft)
  const consume = candidate => transaction(pool, tx => catalogueApprovals.consume(tx, approvalId, candidate))
  const replacements = {
    actorId: fixture.buyerId, businessId: fixture.otherBusinessId, action: 'withdraw',
    productId: randomUUID(), draftRevision: 2, expectedRevision: 2, contentDigest: '0'.repeat(64)
  }
  for (const [key, value] of Object.entries(replacements)) {
    await assert.rejects(consume({ ...binding, [key]: value }), /invalid_or_expired_approval/)
  }
  const attempts = await Promise.allSettled([consume(binding), consume(binding)])
  assert.equal(attempts.filter(result => result.status === 'fulfilled').length, 1)
  assert.match(attempts.find(result => result.status === 'rejected').reason.message, /invalid_or_expired_approval/)
}))

test('outbox failure rolls back consumption and every catalogue write, allowing retry', () => isolated(async (pool, service) => {
  const cmd = command(await service.prepare(draft))
  await pool.query('ALTER TABLE catalogue_outbox ADD CONSTRAINT injected_failure CHECK (false)')
  await assert.rejects(service.confirm(cmd), /injected_failure/)
  const approval = await pool.query('SELECT consumed_at FROM catalogue_approvals WHERE id=$1', [cmd.approvalId])
  assert.equal(approval.rows[0].consumed_at, null)
  const product = await pool.query('SELECT data FROM products WHERE id=$1', [draft.productId])
  assert.equal(product.rows[0].data.status, 'pending_review')
  assert.equal(product.rows[0].data.revision, 1)
  for (const table of ['catalogue_audit', 'catalogue_outbox', 'command_results']) {
    assert.equal((await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n, 0)
  }
  await pool.query('ALTER TABLE catalogue_outbox DROP CONSTRAINT injected_failure')
  assert.equal((await service.confirm(cmd)).revision, 2)
}))
