import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {localPool,Pool,migrate} from '../dist/database.js'
import {seed,fixture} from '../dist/seed.js'
import {createSellerServer} from '../seller-server.mjs'
import {provisionSession,tokenHash} from '../local-session.mjs'
import {provisionGuestBuyerSession,resolveBuyerSession,revokeGuestBuyerSession} from '../buyer-session.mjs'

test('buyer requests use published terms, isolate guests, survive reconnect and fill only owning seller dashboard',async()=>{
 const admin=localPool(),name='wakilku_orders_'+randomUUID().replaceAll('-',''),url=new URL(process.env.DATABASE_URL);url.pathname='/'+name
 let pool,server,reopened
 try {
  await admin.query(`CREATE DATABASE ${name}`);pool=new Pool({connectionString:url.href});await migrate(pool,10);await seed(pool);await migrate(pool);await migrate(pool)
  const seller=await provisionSession(pool,'seller'),other=await provisionSession(pool,'other-seller')
  const guest1=await provisionGuestBuyerSession(pool,fixture.businessId),guest2=await provisionGuestBuyerSession(pool,fixture.businessId)
  assert.notEqual(guest1,guest2)
  assert.notEqual((await resolveBuyerSession(pool,'Bearer '+guest1)).actorId,(await resolveBuyerSession(pool,'Bearer '+guest2)).actorId)
  await assert.rejects(provisionGuestBuyerSession(pool,randomUUID()),/shop_unavailable/)
  let base
  async function start(p){server=createSellerServer({pool:p});server.listen(0,'127.0.0.1');await once(server,'listening');base=`http://127.0.0.1:${server.address().port}`}
  async function close(){server.closeAllConnections();await new Promise(r=>server.close(r))}
  await start(pool)
  async function req(path,method='GET',body,token=seller,key){const res=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...(key?{'Idempotency-Key':key}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:res.status,...await res.json()}}
  const path=`/v1/buyer/businesses/${fixture.businessId}/order-requests`,sellerPath='/v1/seller/order-requests'
  const input={contact:{name:'Test Buyer',destination:'buyer@example.test'},product_id:fixture.productId,expected_revision:2,quantity:2,confirmed:true}
  assert.deepEqual((await req(sellerPath)).data,{order_requests:[]})
  assert.equal((await req(sellerPath,'GET',undefined,guest1)).status,403)
  assert.equal((await req(path,'POST',input,seller,'seller-denied')).status,403)
  assert.equal((await req(path,'POST',input,guest1,'hidden-product')).status,404)
  const {contact,...legacyInput}=input
  assert.equal((await req(path,'POST',legacyInput,guest1,'missing-contact')).status,400)
  assert.equal((await req(path,'POST',{...input,contact:{name:'Test Buyer',destination:'broken'}},guest1,'invalid-contact')).status,400)
  const publicDirectory=(await req('/v1/public/businesses','GET',undefined,null)).data
  assert.ok(publicDirectory.businesses.some(b=>b.id===fixture.businessId))
  const route=`/v1/products/${fixture.productId}`
  const review=(await req(route+'/review','POST',{action:'publish',expected_revision:1,draft_revision:1})).data
  assert.equal((await req(route+'/publish','POST',{approval_id:review.approval_id,expected_revision:1,draft_revision:1,confirmed:true},seller,'publish')).status,200)
  assert.equal((await req(path,'POST',{...input,expected_revision:1},guest1,'stale')).status,409)
  assert.equal((await req(path,'POST',{...input,quantity:0},guest1,'zero')).status,400)
  assert.equal((await req(path,'POST',{...input,quantity:Number.MAX_SAFE_INTEGER},guest1,'overflow')).status,400)
  assert.equal((await req(path,'POST',{...input,total_minor:1},guest1,'injected')).status,400)
  assert.equal((await req(path,'POST',{...input,confirmed:false},guest1,'not-confirmed')).status,400)
  const replies=await Promise.all([req(path,'POST',input,guest1,'first'),req(path,'POST',input,guest1,'first')])
  assert.equal(replies[0].status,200,JSON.stringify(replies[0]));assert.deepEqual(replies[0].data,replies[1].data)
  const order=replies[0].data
  assert.equal(order.total_minor,5600);assert.equal(order.unit_price_minor,2800);assert.equal(order.quantity_per_unit,10);assert.equal(order.unit,'box');assert.equal(order.status,'requested')
  assert.equal(order.buyer_id,undefined);assert.equal(order.payment_status,undefined)
  assert.equal((await req(path,'POST',{...input,quantity:3},guest1,'first')).status,409)
  const second=(await req(path,'POST',input,guest2,'first')).data
  assert.notEqual(second.id,order.id)
  assert.equal((await req(`/v1/buyer/order-requests/${order.id}`,'GET',undefined,guest2)).status,404)
  assert.equal((await req(`/v1/buyer/order-requests/${order.id}`,'GET',undefined,guest1)).status,200)
  assert.equal((await req(sellerPath+'/'+order.id,'GET',undefined,other)).status,404)
  assert.deepEqual((await req(sellerPath,'GET',undefined,other)).data,{order_requests:[]})
  assert.equal((await req(`/v1/buyer/businesses/${fixture.otherBusinessId}/order-requests`,'POST',input,guest1,'cross')).status,404)
  await close();reopened=new Pool({connectionString:url.href});await start(reopened)
  assert.equal((await req(sellerPath)).data.order_requests.length,2)
  assert.deepEqual((await req(sellerPath+'/'+order.id)).data,order)
  assert.deepEqual(order.contact,input.contact)
  assert.ok((await req(sellerPath)).data.order_requests.every(row=>!('contact' in row)))
  await pool.query("CREATE FUNCTION fail_request_event() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.event->>'event_type'='order.requested.v1' THEN RAISE EXCEPTION 'test rollback'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_request_event BEFORE INSERT ON catalogue_outbox FOR EACH ROW EXECUTE FUNCTION fail_request_event()")
  assert.equal((await req(path,'POST',input,guest1,'rollback')).status,500)
  assert.equal((await pool.query('SELECT count(*)::int n FROM order_requests')).rows[0].n,2)
  assert.equal((await pool.query('SELECT count(*)::int n FROM order_request_audit')).rows[0].n,2)
  await pool.query('DROP TRIGGER fail_request_event ON catalogue_outbox')
  const withdraw=(await req(route+'/review','POST',{action:'withdraw',expected_revision:2,draft_revision:1})).data
  assert.equal((await req(route+'/unpublish','POST',{approval_id:withdraw.approval_id,expected_revision:2,draft_revision:1,confirmed:true},seller,'withdraw')).status,200)
  assert.equal((await req(path,'POST',input,guest1,'after-withdraw')).status,404)
  assert.deepEqual((await req(path,'POST',input,guest1,'first')).data,order)
  await revokeGuestBuyerSession(pool,guest1);await revokeGuestBuyerSession(pool,guest1)
  assert.equal((await req(`/v1/buyer/order-requests/${order.id}`,'GET',undefined,guest1)).status,401)
  await pool.query("UPDATE local_demo_sessions SET expires_at=clock_timestamp()-interval '1 second' WHERE token_hash=$1",[tokenHash(guest2)])
  assert.equal((await req(path,'POST',input,guest2,'expired')).status,401)
  await pool.query("UPDATE businesses SET data=jsonb_set(data,'{status}','\"unpublished\"') WHERE id=$1",[fixture.businessId])
  assert.ok(!(await req('/v1/public/businesses','GET',undefined,null)).data.businesses.some(b=>b.id===fixture.businessId))
  assert.deepEqual((await req(`/v1/public/businesses/${fixture.businessId}/catalogue`,'GET',undefined,null)).data,{businesses:[],products:[]})
  await assert.rejects(provisionGuestBuyerSession(pool,fixture.businessId),/shop_unavailable/)
  await close()
 }finally{if(server?.listening){server.closeAllConnections();await new Promise(r=>server.close(r))}if(reopened)await reopened.end();if(pool)await pool.end();await admin.query(`DROP DATABASE IF EXISTS ${name}`);await admin.end()}
})
