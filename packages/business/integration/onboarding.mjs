import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {createDecisionServer} from '../../ai-core/server/decision-http.mjs'
import {localPool,Pool,migrate} from '../dist/database.js'
import {seed,seedOnboarding,fixture} from '../dist/seed.js'
import {createSellerServer} from '../seller-server.mjs'
import {provisionSession,tokenHash} from '../local-session.mjs'

async function database(run) {
  const admin=localPool(),name='wakilku_onboard_'+randomUUID().replaceAll('-','')
  const url=new URL(process.env.DATABASE_URL);url.pathname='/'+name
  let pool
  try {await admin.query(`CREATE DATABASE ${name}`);pool=new Pool({connectionString:url.href});await migrate(pool);await run(pool,url)}
  finally {if(pool)await pool.end();await admin.query(`DROP DATABASE IF EXISTS ${name}`);await admin.end()}
}
async function close(server) {if(server?.listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}}
async function listen(server) {server.listen(0,'127.0.0.1');await once(server,'listening');return `http://127.0.0.1:${server.address().port}`}

test('onboarding seed refuses an existing standard fixture',async()=>database(async pool=>{
  await seed(pool)
  await assert.rejects(seedOnboarding(pool),/onboarding_requires_empty_database/)
  assert.equal((await pool.query('SELECT data FROM businesses WHERE id=$1',[fixture.businessId])).rows[0].data.status,'published')
}))

test('trusted claim and private progress survive reload; first shop/product release is exact and atomic',async t=>database(async(pool,url)=>{
  const token = randomUUID()
  const decisions = createDecisionServer({tokens:{external:token}, screen:async()=>({route:'continue_untrusted', reason_code:'below_threshold', policy_version:'wakilku-screen-v2'})})
  await listen(decisions)
  t.after(()=>close(decisions))
  process.env.WAKILKU_DECISION_PORT=String(decisions.address().port)
  process.env.WAKILKU_DECISION_EXTERNAL_TOKEN=token
  await seedOnboarding(pool);await seedOnboarding(pool)
  const memberships=(await pool.query('SELECT * FROM memberships ORDER BY actor_id')).rows
  const seller=await provisionSession(pool,'seller'),buyer=await provisionSession(pool,'buyer'),other=await provisionSession(pool,'other-seller')
  let server=createSellerServer({pool}),base=await listen(server),reopened
  const root='/v1/seller/onboarding',productPath=`/v1/seller/products/${fixture.productId}`,publicPath=`/v1/public/businesses/${fixture.businessId}/catalogue`
  async function request(path,method='GET',body,token=seller,key) {
    const r=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...(key?{'Idempotency-Key':key}:{})},...(body?{body:JSON.stringify(body)}:{})})
    return {status:r.status,body:await r.json()}
  }
  const hidden=async()=>assert.deepEqual((await request(publicPath)).body.data,{businesses:[],products:[]})
  try {
    await hidden()
    assert.equal((await request(root+'/claim','GET',undefined,null)).status,401)
    assert.equal((await request(root+'/claim','POST',{},buyer)).status,403)
    assert.equal((await request(root+'/claim','POST',{business_id:fixture.businessId},other)).status,400)
    const initial=(await request(root+'/claim')).body.data
    assert.equal(initial.claimed,false);assert.equal(initial.business.status,'unpublished')
    const productOnly = await request('/v1/products/'+fixture.productId+'/review','POST',{
    action:'publish',expected_revision:1,draft_revision:1
  })
  assert.equal(productOnly.status,409)
  assert.equal(productOnly.body.error.code,'first_shop_release_required')
  assert.deepEqual(initial.products[0].missing_fields,['availability'])
    assert.equal(initial.products[0].import,null)
    const claims=await Promise.all([request(root+'/claim','POST',{}),request(root+'/claim','POST',{})])
    assert.deepEqual(claims[0].body.data,claims[1].body.data)
    assert.equal((await pool.query('SELECT count(*)::int n FROM seller_onboarding_claims')).rows[0].n,1)
    assert.deepEqual((await request(root+'/claim','GET',undefined,other)).body.data.products,[])
    assert.deepEqual((await pool.query('SELECT * FROM memberships ORDER BY actor_id')).rows,memberships)
    const selection={product_id:fixture.productId,expected_business_revision:1,expected_revision:1,draft_revision:1,profile_draft_revision:1}
    assert.equal((await request(root+'/review','POST',selection)).body.error.code,'onboarding_import_required')
    const imported=await request(productPath+'/import','POST',{draft_revision:1,source_url:'https://ah-bakes.example/',snapshot_id:'ah-bakes-v1'})
    assert.equal(imported.status,200)
    const progress=(await request(root+'/claim')).body.data.products[0]
    assert.equal(progress.draft_revision,2);assert.equal(progress.import.draft_revision,2)
    assert.equal(progress.import.matches_current_draft,true)
    assert.deepEqual(progress.import.missing_fields,['availability'])
    assert.equal((await request(root+'/review','POST',{...selection,draft_revision:2})).body.error.code,'onboarding_incomplete')
    const {id,business_id,status,revision,created_at,updated_at,...fields}=imported.body.data.draft.data
    await request(productPath+'/draft','PUT',{draft_revision:2,fields:{...fields,availability:'made_to_order'}})
    await close(server);reopened=new Pool({connectionString:url.href});server=createSellerServer({pool:reopened});base=await listen(server)
    const resumed=(await request(root+'/claim')).body.data
    assert.equal(resumed.claimed_at,claims[0].body.data.claimed_at)
    assert.equal(resumed.products[0].draft_revision,3)
    assert.equal(resumed.products[0].import.matches_current_draft,false)
    assert.deepEqual(resumed.products[0].missing_fields,[])
    assert.deepEqual(resumed.products[0].import.missing_fields,['availability'])
    const ready={...selection,draft_revision:3}
    const oldCard=(await request(root+'/review','POST',ready)).body.data
    const links=[{kind:'website',label:'Sample shop',url:'https://example.com/onboarding'}]
    await request('/v1/seller/business/profile/draft','PUT',{draft_revision:1,links,location_visibility:'private'})
    const confirmation=card=>Object.fromEntries([...Object.keys(selection),'approval_id'].map(key=>[key,card[key]]).concat([['confirmed',true]]))
    assert.equal((await request(root+'/confirm','POST',confirmation(oldCard),seller,'stale')).status,409)
    const current={...ready,profile_draft_revision:2}
    const rogue=randomUUID()
    await pool.query("INSERT INTO products SELECT $1::uuid,business_id,jsonb_set(jsonb_set(data,'{id}',to_jsonb(($1::uuid)::text)),'{status}','\"published\"') FROM products WHERE id=$2",[rogue,fixture.productId])
    assert.equal((await request(root+'/review','POST',current)).body.error.code,'onboarding_unreviewed_publication')
    await pool.query('DELETE FROM products WHERE id=$1',[rogue])
    const card=(await request(root+'/review','POST',current)).body.data
    assert.equal(card.location_visibility,'private');assert.deepEqual(card.business.links,links)
    assert.equal(card.product.availability,'made_to_order');assert.equal(card.import.draft_revision,2)
    assert.equal((await request(root+'/confirm','POST',{...confirmation(card),confirmed:false},seller,'false')).status,400)
    await request(root+'/claim','POST',{},other)
    assert.equal((await request(root+'/confirm','POST',confirmation(card),other,'other')).status,404)
    await pool.query("CREATE FUNCTION reject_onboard_event() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected rollback'; END $$")
    await pool.query('CREATE TRIGGER reject_onboard_event BEFORE INSERT ON catalogue_outbox FOR EACH ROW EXECUTE FUNCTION reject_onboard_event()')
    assert.equal((await request(root+'/confirm','POST',confirmation(card),seller,'first')).status,500)
    await hidden()
    assert.equal((await pool.query('SELECT count(*)::int n FROM catalogue_audit')).rows[0].n,0)
    assert.equal((await pool.query('SELECT count(*)::int n FROM business_profile_audit')).rows[0].n,0)
    assert.equal((await pool.query('SELECT consumed_at FROM catalogue_approvals WHERE id=$1',[card.approval_id])).rows[0].consumed_at,null)
    await pool.query('DROP TRIGGER reject_onboard_event ON catalogue_outbox')
    const results=await Promise.all([request(root+'/confirm','POST',confirmation(card),seller,'first'),request(root+'/confirm','POST',confirmation(card),seller,'first')])
    assert.equal(results[0].status,200,JSON.stringify(results[0].body));assert.deepEqual(results[0].body.data,results[1].body.data)
    assert.equal(results[0].body.data.business.status,'published');assert.equal(results[0].body.data.product.status,'published')
    const published=(await request(publicPath)).body.data
    assert.equal(published.businesses.length,1);assert.equal(published.products.length,1)
    assert.equal(published.products[0].price_minor,2800);assert.deepEqual(published.businesses[0].links,links)
    assert.equal((await pool.query('SELECT count(*)::int n FROM catalogue_outbox')).rows[0].n,2)
    assert.equal((await request(root+'/confirm','POST',{...confirmation(card),draft_revision:4},seller,'first')).status,409)
    await seedOnboarding(pool)
    assert.deepEqual((await request(publicPath)).body.data,published)
    await pool.query('UPDATE local_demo_sessions SET revoked_at=clock_timestamp() WHERE token_hash=$1',[tokenHash(seller)])
    assert.equal((await request(root+'/claim')).status,401)
  } finally {await close(server);if(reopened)await reopened.end()}
}))
