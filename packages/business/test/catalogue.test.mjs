import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { Pool, localPool, migrate } from '../dist/database.js'
import { Catalogue } from '../dist/catalogue.js'
import { fixture, seed } from '../dist/seed.js'
import { installTestApprovals,testApprovals } from '../test-support/approvals.mjs'
import { search, productDetails } from '../../buyer-agent/catalogue.mjs'
const seller={actorId:fixture.sellerId,businessId:fixture.businessId}
const buyer={...seller,actorId:fixture.buyerId}
const other={actorId:fixture.otherSellerId,businessId:fixture.otherBusinessId}
const id=fixture.productId
async function fresh(run) {
  const admin=localPool()
  const name='wakilku_test_'+randomUUID().replaceAll('-','')
  const url=new URL(process.env.DATABASE_URL);url.pathname='/'+name
  let pool
  try {
    await admin.query(`CREATE DATABASE "${name}"`)
    pool=new Pool({connectionString:url.href})
    await migrate(pool);await migrate(pool);await seed(pool);await seed(pool)
    await installTestApprovals(pool)
    await run(pool,new Catalogue(pool,testApprovals),url.href)
  } finally {
    if(pool) await pool.end()
    await admin.query(`DROP DATABASE IF EXISTS "${name}"`)
    await admin.end()
  }
}
async function command(service,action='publish',expectedRevision=1,draftRevision=1) {
  const card=await service.prepareConfirmation(seller,id,action,expectedRevision,draftRevision)
  return {productId:id,action,expectedRevision,draftRevision,approvalId:card.approvalId,idempotencyKey:randomUUID(),requestId:randomUUID()}
}
function edit(data,price) {
  const keys=['name','description','category','price_minor','currency','unit','quantity_per_unit','media','tags','availability']
  return {...Object.fromEntries(keys.map(k=>[k,data[k]])),price_minor:price}
}

test('real PostgreSQL: private draft, publish, buyer-compatible read, reconnect, reimport, withdrawal',async()=>fresh(async(pool,service,url)=>{
  assert.equal((await service.readPublished(fixture.businessId)).products.length,0)
  const cmd=await command(service)
  const result=await service.confirm(seller,cmd)
  assert.equal(result.id,id);assert.equal(result.price_minor,2800);assert.equal(result.quantity_per_unit,10)
  const snapshot=await service.readPublished(fixture.businessId)
  assert.equal(search(snapshot,{query:'biskut',max_price_sen:3000})[0].product_id,id)
  assert.equal(productDetails(snapshot,{product_ids:[id]})[0].price_minor,2800)
  assert.deepEqual(Object.keys(snapshot).sort(),['businesses','products'])
  assert.equal(JSON.stringify(snapshot).includes('approvalId'),false)
  const secondPool=new Pool({connectionString:url})
  try {assert.deepEqual(await new Catalogue(secondPool,testApprovals).readPublished(fixture.businessId),snapshot)} finally {await secondPool.end()}
  const draft=await service.getDraft(seller,id)
  await service.saveDraft(seller,id,1,edit(draft.data,3000))
  assert.equal((await service.getDraft(seller,id)).data.price_minor,3000)
  assert.equal((await service.readPublished(fixture.businessId)).products[0].price_minor,2800)
  const withdraw=await command(service,'withdraw',2,2)
  await service.confirm(seller,withdraw)
  assert.equal((await service.readPublished(fixture.businessId)).products.length,0)
  assert.deepEqual(await service.confirm(seller,cmd),result)
  assert.equal((await service.readPublished(fixture.businessId)).products.length,0)
  const publishAgain=await command(service,'publish',3,2)
  assert.equal((await service.confirm(seller,publishAgain)).price_minor,3000)
  await pool.query("UPDATE businesses SET data=jsonb_set(data,'{status}','\"unpublished\"') WHERE id=$1",[fixture.businessId])
  assert.deepEqual(await service.readPublished(fixture.businessId),{businesses:[],products:[]})
}))

test('concurrent retries commit one product revision, audit and event; changed replay rejected',async()=>fresh(async(pool,service)=>{
  const cmd=await command(service)
  const [a,b]=await Promise.all([service.confirm(seller,cmd),service.confirm(seller,cmd)])
  assert.deepEqual(a,b)
  for(const table of ['catalogue_audit','catalogue_outbox','command_results']) assert.equal((await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n,1)
  await assert.rejects(service.confirm(seller,{...cmd,expectedRevision:2}),/idempotency_conflict/)
  const event=(await pool.query('SELECT event FROM catalogue_outbox')).rows[0].event
  assert.equal(event.event_type,'product.published.v1');assert.deepEqual(event.data,{product_id:id,revision:2})
}))

test('database membership, shop scope, stale revisions, expiry and altered confirmation fail closed',async()=>fresh(async(pool,service)=>{
  for(const ctx of [buyer,other]) {
    await assert.rejects(service.getDraft(ctx,id),/forbidden|not_found/)
    await assert.rejects(service.prepareConfirmation(ctx,id,'publish',1,1),/forbidden|not_found/)
  }
  const cmd=await command(service)
  await assert.rejects(service.confirm(buyer,cmd),/forbidden/)
  await assert.rejects(service.confirm(other,cmd),/not_found/)
  assert.equal((await service.readPublished(other.businessId)).products.length,0)
  const draft=await service.getDraft(seller,id)
  await service.saveDraft(seller,id,1,edit(draft.data,3000))
  await assert.rejects(service.confirm(seller,cmd),/revision_conflict/)
  await assert.rejects(service.saveDraft(seller,id,1,edit(draft.data,2800)),/revision_conflict/)
  await assert.rejects(service.confirm(seller,{...cmd,draftRevision:2}),/invalid_or_expired_approval/)
  const freshCmd=await command(service,'publish',1,2)
  await pool.query("UPDATE test_approvals SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1",[freshCmd.approvalId])
  await assert.rejects(service.confirm(seller,freshCmd),/invalid_or_expired_approval/)
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM catalogue_outbox')).rows[0].n,0)
}))

test('outbox failure rolls back product, consumed approval, audit and replay result together',async()=>fresh(async(pool,service)=>{
  const cmd=await command(service)
  await pool.query("ALTER TABLE catalogue_outbox ADD CONSTRAINT injected_failure CHECK (false)")
  await assert.rejects(service.confirm(seller,cmd),/injected_failure/)
  assert.equal((await service.readPublished(fixture.businessId)).products.length,0)
  assert.equal((await pool.query('SELECT consumed FROM test_approvals WHERE id=$1',[cmd.approvalId])).rows[0].consumed,false)
  for(const table of ['catalogue_audit','catalogue_outbox','command_results']) assert.equal((await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n,0)
  await pool.query('ALTER TABLE catalogue_outbox DROP CONSTRAINT injected_failure')
  await service.confirm(seller,cmd)
  assert.equal((await service.readPublished(fixture.businessId)).products[0].price_minor,2800)
}))

test('canonical schema rejects invalid money, pack quantity and private field injection',async()=>fresh(async(pool,service)=>{
  const draft=await service.getDraft(seller,id)
  for(const changes of [{price_minor:28.5},{quantity_per_unit:0},{currency:'USD'},{private_floor:1}])
    await assert.rejects(service.saveDraft(seller,id,1,{...edit(draft.data,2800),...changes}),/invalid_/)
  assert.equal((await service.getDraft(seller,id)).revision,1)
}))

test('public projection strips unexpected private keys; publication requires shop-owned media',async()=>fresh(async(pool,service)=>{
  const draft=await service.getDraft(seller,id)
  await service.saveDraft(seller,id,1,{...edit(draft.data,2800),media:[{asset_id:randomUUID(),type:'image'}]})
  await assert.rejects(command(service,'publish',1,2),/asset_not_owned/)
  await service.saveDraft(seller,id,2,edit(draft.data,2800))
  await service.confirm(seller,await command(service,'publish',1,3))
  await pool.query("UPDATE products SET data=data || '{\"private_floor\":100}'::jsonb WHERE id=$1",[id])
  await pool.query("UPDATE businesses SET data=data || '{\"private_phone\":\"fictional-hidden\"}'::jsonb WHERE id=$1",[fixture.businessId])
  const snapshot=JSON.stringify(await service.readPublished(fixture.businessId))
  assert.equal(snapshot.includes('private_floor'),false);assert.equal(snapshot.includes('private_phone'),false)
}))
