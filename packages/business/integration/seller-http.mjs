import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createEnquiryReceiver } from '../../seller-agent/enquiries.mjs'
import { once } from 'node:events'
import test from 'node:test'
import sharp from 'sharp'
import { Pool,localPool,migrate } from '../dist/database.js'
import { seed,fixture } from '../dist/seed.js'
import { Catalogue } from '../dist/catalogue.js'
import { catalogueApprovals } from '../../seller-approval/approvals.mjs'
import { createSellerServer } from '../seller-server.mjs'
import { createDecisionServer } from '../../ai-core/server/decision-http.mjs'
import { zeroRiskBuyerTurn } from '../../ai-core/test-support/zero-risk-buyer.mjs'
import { createScreen } from '../../ai-core/server/decisions.mts'
import { provisionSession,tokenHash } from '../local-session.mjs'
import { createBuyerServer } from '../../buyer-agent/server.mjs'
import { cleanRehearsalProfile } from '../rehearsal-profile.mjs'
import { loadLavaaObservation, provisionObservationSession, loadObservationRecords, provisionObservationDirectorySession, loadObservationLinkRecords } from '../source-observations.mjs'

async function database(run) {
  const admin=localPool()
  const db='wakilku_http_'+randomUUID().replaceAll('-','')
  const url=new URL(process.env.DATABASE_URL);url.pathname='/'+db
  let pool
  try {
    await admin.query(`CREATE DATABASE ${db}`)
    pool=new Pool({connectionString:url.href})
    await run(pool,url)
  } finally {
    if(pool) await pool.end()
    await admin.query(`DROP DATABASE IF EXISTS ${db}`)
    await admin.end()
  }
}
async function listen(server) {server.listen(0,'127.0.0.1');await once(server,'listening');return `http://127.0.0.1:${server.address().port}`}
async function close(server) {if(server?.listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}}

test('seller inbox scopes reads and handling to the current shop', async t => database(async pool => {
  await migrate(pool)
  await seed(pool)
  const seller = await provisionSession(pool, 'seller')
  const other = await provisionSession(pool, 'other-seller')
  const buyer = await provisionSession(pool, 'buyer')
  const dir = await mkdtemp(join(tmpdir(), 'seller-inbox-'))
  const enquiryDbPath = join(dir, 'receipts.sqlite')
  const ownId = randomUUID(), otherId = randomUUID(), missing = randomUUID()
  const terms = 'a'.repeat(64), received = '2026-01-10T12:00:00.000Z'
  // Open a receipt file created by the previous receiver, before handled state existed.
  const db = new DatabaseSync(enquiryDbPath)
  db.exec(`CREATE TABLE product_enquiries (
    request_id TEXT PRIMARY KEY COLLATE NOCASE, business_id TEXT NOT NULL, product_id TEXT NOT NULL,
    terms_version TEXT NOT NULL, topic TEXT NOT NULL, created_at TEXT NOT NULL)`)
  const insert = db.prepare('INSERT INTO product_enquiries VALUES (?, ?, ?, ?, ?, ?)')
  insert.run(ownId, fixture.businessId, fixture.productId, terms, 'availability', received)
  insert.run(otherId, fixture.otherBusinessId, randomUUID(), terms, 'pickup', '2026-01-11T12:00:00.000Z')
  let server = createSellerServer({pool, enquiryDbPath}), base = await listen(server)
  async function request(token, path = '', body) {
    const response = await fetch(base + '/v1/seller/enquiries' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { ...(token && {Authorization: 'Bearer ' + token}), ...(body && {'Content-Type': 'application/json'}) },
      body: JSON.stringify(body)
    })
    assert.equal(response.headers.get('cache-control'), 'no-store')
    const result = await response.json()
    return {status: response.status, data: result.data ?? result.error}
  }
  try {
    await t.test('sellers can list and read only their own receipts', async () => {
      for (const [token, own, foreign] of [[seller, ownId, otherId], [other, otherId, ownId]]) {
        const list = await request(token)
        assert.equal(list.status, 200)
        assert.deepEqual(list.data.entries.map(e => e.request_id), [own])
        assert.equal(list.data.next_before, null)
        const detail = await request(token, '/' + own)
        assert.equal(detail.status, 200)
        assert.deepEqual(detail.data, list.data.entries[0])
        assert.equal(detail.data.handled_at, null)
        const denied = await request(token, '/' + foreign)
        assert.deepEqual(denied, {status: 404, data: {code: 'not_found'}})
        assert.deepEqual(denied, await request(token, '/' + missing))
      }
      for (const [token, status] of [[null, 401], [buyer, 403]]) {
        assert.equal((await request(token)).status, status)
        assert.equal((await request(token, '/' + ownId)).status, status)
        assert.equal((await request(token, '/' + ownId + '/handle', {})).status, status)
      }
    })
    await t.test('knowing the other receipt ID cannot mark it handled', async () => {
      for (const [token, foreign] of [[seller, otherId], [other, ownId]]) {
        const denied = await request(token, '/' + foreign + '/handle', {})
        assert.deepEqual(denied, {status: 404, data: {code: 'not_found'}})
        assert.deepEqual(denied, await request(token, '/' + missing + '/handle', {}))
      }
      assert.equal((await request(other, '/' + ownId + '/handle', {business_id: fixture.businessId})).status, 400)
      assert.equal((await request(seller, '/' + ownId)).data.handled_at, null)
      assert.equal((await request(other, '/' + otherId)).data.handled_at, null)
    })
    await t.test('handling once survives concurrent retries, restart and receiver replay', async () => {
      const [first, retry] = await Promise.all([request(seller, '/' + ownId + '/handle', {}),
        request(seller, '/' + ownId + '/handle', {})])
      assert.equal(first.status, 200)
      assert.ok(Number.isFinite(Date.parse(first.data.handled_at)))
      assert.deepEqual(retry, first)
      assert.deepEqual(db.prepare('SELECT handled_by FROM handled_enquiries').all().map(row => row.handled_by), [fixture.sellerId])
      await close(server)
      server = createSellerServer({pool, enquiryDbPath})
      base = await listen(server)
      const receiver = createEnquiryReceiver({shopId: fixture.businessId, dbPath: enquiryDbPath, catalogue: () => {throw Error('offline')}})
      try {
        const {port} = await receiver.listen()
        const replay = await fetch('http://127.0.0.1:' + port + '/enquiries', {method: 'POST',
          headers: {'Content-Type':'application/json', 'Idempotency-Key':ownId},
          body: JSON.stringify({type:'product_enquiry', request_id:ownId, business_id:fixture.businessId,
            product_id:fixture.productId, terms_version:terms, topic:'availability'})})
        assert.equal(replay.status, 200)
        assert.equal((await replay.json()).status, 'accepted')
      } finally { await receiver.close() }
      assert.deepEqual(await request(seller, '/' + ownId + '/handle', {}), first)
      assert.deepEqual((await request(seller)).data.entries, [first.data])
      assert.equal((await request(other, '/' + otherId)).data.handled_at, null)
      assert.equal((await request(other, '/' + ownId)).status, 404)
      assert.equal((await request(other, '/' + ownId + '/handle', {})).status, 404)
      const otherHandled = await request(other, '/' + otherId + '/handle', {})
      assert.equal(otherHandled.status, 200)
      assert.ok(otherHandled.data.handled_at)
      assert.deepEqual(await request(seller, '/' + ownId), first)
    })
    await t.test('older pages and cursors stay shop scoped even when receipt times match', async () => {
      const ids = new Set([ownId])
      for (let i = 0; i < 45; i++) {
        const id = randomUUID()
        insert.run(id, fixture.businessId, fixture.productId, terms, 'pack_options', received)
        ids.add(id)
      }
      const first = (await request(seller)).data
      assert.ok(first.next_before)
      const second = (await request(seller, '?before=' + first.next_before)).data
      assert.equal(second.next_before, null)
      const seen = [...first.entries, ...second.entries].map(e => e.request_id)
      assert.equal(seen.length, ids.size)
      assert.deepEqual(new Set(seen), ids)
      assert.deepEqual((await request(seller, '?before=' + otherId)).data, {entries: [], next_before: null})
    })
  } finally {
    await close(server)
    db.close()
    await rm(dir, {recursive: true, force: true})
  }
}))

test('seller profile links require scoped exact review and commit with audit/outbox; maps stay explicit',async()=>database(async pool=>{
  await migrate(pool);await seed(pool)
  const server=createSellerServer({pool}),base=await listen(server)
  const seller=await provisionSession(pool,'seller'),buyer=await provisionSession(pool,'buyer'),other=await provisionSession(pool,'other-seller')
  const path='/v1/seller/business/profile'
  async function request(route,method='GET',body,token=seller,key) {
    const r=await fetch(base+route,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...(key?{'Idempotency-Key':key}:{})},...(body?{body:JSON.stringify(body)}:{})})
    return {status:r.status,body:await r.json()}
  }
  const publicRead=async()=>(await request(`/v1/public/businesses/${fixture.businessId}/catalogue`)).body.data.businesses[0]
  try {
    assert.equal((await request(path,'GET',undefined,null)).status,401)
    assert.equal((await request(path,'GET',undefined,buyer)).status,403)
    const original=(await request(path)).body.data
    const links=[{kind:'social',label:'Sample social destination',url:'https://example.com/social'},{kind:'custom',label:'Sample booking',url:'https://example.com/book'}]
    const draft={draft_revision:1,links,location_visibility:'private'}
    assert.equal((await request(path+'/draft','PUT',{...draft,business_id:fixture.otherBusinessId})).status,400)
    for(const url of ['javascript:alert(1)','https://127.0.0.1/','https://linktr.ee/seller','https://sub.linktree.com/seller'])
      assert.equal((await request(path+'/draft','PUT',{...draft,links:[{...links[0],url}]})).status,400)
    assert.equal((await request(path+'/draft','PUT',draft)).status,200)
    assert.deepEqual((await publicRead()).links,original.business.links)
    assert.equal((await request(path+'/draft','PUT',draft)).status,409)
    const oldReview=(await request(path+'/review','POST',{expected_revision:1,draft_revision:2})).body.data
    assert.equal((await request(path+'/draft','PUT',{...draft,draft_revision:2,links:[...links].reverse()})).status,200)
    const confirmBody=card=>({approval_id:card.approval_id,expected_revision:card.expected_revision,draft_revision:card.draft_revision,confirmed:true})
    assert.equal((await request(path+'/confirm','POST',confirmBody(oldReview),seller,'stale')).status,409)
    const card=(await request(path+'/review','POST',{expected_revision:1,draft_revision:3})).body.data
    assert.equal((await request(path+'/confirm','POST',{...confirmBody(card),confirmed:false},seller,'no')).status,400)
    assert.equal((await request(path+'/confirm','POST',confirmBody(card),other,'other')).status,409)
    const approved=await request(path+'/confirm','POST',confirmBody(card),seller,'profile-1')
    assert.equal(approved.status,200,JSON.stringify(approved.body))
    assert.deepEqual(approved.body.data.links,[...links].reverse())
    assert.equal(approved.body.data.revision,2)
    assert.deepEqual((await request(path+'/confirm','POST',confirmBody(card),seller,'profile-1')).body.data,approved.body.data)
    assert.equal((await request(path+'/confirm','POST',{...confirmBody(card),draft_revision:4},seller,'profile-1')).status,409)
    assert.deepEqual((await publicRead()).links,approved.body.data.links)
    const map={kind:'custom',label:'Directions',url:'https://maps.google.com/?q=Puchong'}
    assert.equal((await request(path+'/draft','PUT',{...draft,draft_revision:3,links:[map]})).status,400)
    assert.equal((await request(path+'/draft','PUT',{draft_revision:3,links:[map],location_visibility:'public'})).status,200)
    const mapReview=(await request(path+'/review','POST',{expected_revision:2,draft_revision:4})).body.data
    await pool.query("CREATE FUNCTION reject_profile_event() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected rollback'; END $$")
    await pool.query('CREATE TRIGGER reject_profile_event BEFORE INSERT ON catalogue_outbox FOR EACH ROW EXECUTE FUNCTION reject_profile_event()')
    assert.equal((await request(path+'/confirm','POST',confirmBody(mapReview),seller,'map-1')).status,500)
    assert.deepEqual((await publicRead()).links,approved.body.data.links)
    assert.equal((await pool.query('SELECT count(*)::int n FROM business_profile_audit')).rows[0].n,1)
    await pool.query('DROP TRIGGER reject_profile_event ON catalogue_outbox')
    assert.equal((await request(path+'/confirm','POST',confirmBody(mapReview),seller,'map-1')).status,200)
    assert.deepEqual((await publicRead()).links,[map])
    assert.equal((await pool.query('SELECT count(*)::int n FROM business_profile_audit')).rows[0].n,2)
    assert.equal((await pool.query("SELECT count(*)::int n FROM catalogue_outbox WHERE event->>'event_type'='business.profile_updated.v1'")).rows[0].n,2)
    assert.equal((await pool.query('SELECT data FROM products WHERE id=$1',[fixture.productId])).rows[0].data.revision,1)
    const grandfathered=[{kind:'custom',label:'Existing old link',url:'https://linktr.ee/existing'}]
    await pool.query("UPDATE businesses SET data=jsonb_set(data,'{links}',$2::jsonb) WHERE id=$1",[fixture.businessId,JSON.stringify(grandfathered)])
    assert.deepEqual((await request(path)).body.data.business.links,grandfathered)
  } finally {await close(server)}
}))

test('seller photo staging survives restart and only the published product serves the reviewed bytes', async () => database(async pool => {
  await migrate(pool,8); await seed(pool); await migrate(pool)
  const id=fixture.productId, shop=fixture.businessId, otherId=randomUUID(), otherShopId=randomUUID()
  const seller=await provisionSession(pool,'seller'), buyer=await provisionSession(pool,'buyer'), other=await provisionSession(pool,'other-seller')
  const current=(await pool.query('SELECT data FROM products WHERE id=$1',[id])).rows[0].data
  for(const [productId,businessId] of [[otherId,shop],[otherShopId,fixture.otherBusinessId]]) {
    const copy={...current,id:productId,business_id:businessId,media:[]}
    await pool.query('INSERT INTO products VALUES($1,$2,$3)',[productId,businessId,copy])
    await pool.query('INSERT INTO product_drafts VALUES($1,1,$2)',[productId,copy])
  }
  let server=createSellerServer({pool}), base=await listen(server)
  const keys=['name','description','category','price_minor','currency','unit','quantity_per_unit','media','tags','availability']
  const fields=Object.fromEntries(keys.map(k=>[k,current[k]]))
  const image=sharp({create:{width:24,height:12,channels:3,background:'red'}})
  const bytes=await image.clone().withMetadata({orientation:6}).jpeg().toBuffer()
  const blue=await sharp({create:{width:24,height:12,channels:3,background:'blue'}}).jpeg().toBuffer()
  const key=randomUUID()
  const stage=(over={})=>{
    const {product=id,revision=1,token=seller,data=bytes,uploadKey=key,type='image/jpeg'}=over
    return fetch(base+`/v1/seller/products/${product}/photos`,{method:'POST',headers:{
      ...(token?{authorization:'Bearer '+token}:{}),'content-type':type,'idempotency-key':uploadKey,'x-draft-revision':String(revision)},body:data})
  }
  const preview=(asset,product=id,token=seller)=>fetch(base+`/v1/seller/products/${product}/photos/${asset}`,{
    headers:token?{authorization:'Bearer '+token}:{}})
  const photo=(asset,product=id,business=shop)=>fetch(base+`/v1/public/businesses/${business}/products/${product}/photos/${asset}`)
  async function json(path,method,body,token=seller,key) {
    const r=await fetch(base+path,{method,headers:{authorization:'Bearer '+token,'content-type':'application/json',...(key?{'idempotency-key':key}:{})},body:JSON.stringify(body)})
    return {status:r.status,...await r.json()}
  }
  const save=(revision,asset,product=id,token=seller,type='image')=>json('/v1/seller/products/'+product+'/draft','PUT',
    {draft_revision:revision,fields:{...fields,media:[{asset_id:asset,type},...fields.media]}},token)
  async function confirm(action,expected_revision,draft_revision) {
    const path='/v1/products/'+id+'/',revs={expected_revision,draft_revision}
    const card=await json(path+'review','POST',{action,...revs})
    assert.equal(card.status,200,JSON.stringify(card))
    const applied=await json(path+(action==='withdraw'?'unpublish':'publish'),'POST',{...revs,approval_id:card.data.approval_id,confirmed:true},seller,randomUUID())
    assert.equal(applied.status,200,JSON.stringify(applied))
  }
  try {
    for (const [token,status] of [[null,401],[buyer,403],[other,404]]) assert.equal((await stage({token})).status,status)
    for (const [options,status] of [[{type:'text/plain'},415],[{uploadKey:'invalid'},400],[{data:Buffer.from('invalid')},400],
      [{data:await image.clone().png().toBuffer()},400],[{data:Buffer.alloc(8*1024*1024+1)},413],[{revision:2},409]])
      assert.equal((await stage(options)).status,status)
    const [first,retry]=await Promise.all([stage(),stage()])
    assert.equal(first.status,200); assert.equal(retry.status,200)
    const staged=(await first.json()).data
    assert.equal(staged.draft_revision,1)
    assert.deepEqual((await retry.json()).data,staged)
    assert.equal((await stage({data:blue})).status,409)
    assert.equal((await stage({product:otherId})).status,409)
    const asset=staged.asset_id
    assert.equal((await photo(asset)).status,404)
    const legacy=fields.media.find(item=>item.type==='image').asset_id
    const legacyPreview=await preview(legacy)
    assert.equal(legacyPreview.status,204);assert.equal(legacyPreview.headers.get('cache-control'),'no-store')
    assert.equal((await preview(legacy,otherId)).status,404)
    assert.equal((await preview(asset)).status,404)
    assert.equal((await save(1,asset,otherId)).status,409)
    assert.equal((await save(1,asset,otherShopId,other)).status,409)
    assert.equal((await save(1,asset,id,seller,'video')).status,409)
    const expired=(await (await stage({uploadKey:randomUUID()})).json()).data.asset_id
    await pool.query("UPDATE product_photos SET expires_at=clock_timestamp()-interval '1 second' WHERE asset_id=$1",[expired])
    assert.equal((await save(1,expired)).status,409)
    const stale=(await (await stage({uploadKey:randomUUID()})).json()).data.asset_id
    const saved=await save(1,asset)
    assert.equal(saved.status,200);assert.equal(saved.data.revision,2)
    assert.deepEqual(saved.data.data.media,[{asset_id:asset,type:'image'},...fields.media])
    assert.equal((await save(2,stale)).status,409)
    await close(server);server=createSellerServer({pool});base=await listen(server)
    for(const [token,status] of [[buyer,403],[other,404],[null,401]]) assert.equal((await preview(asset,id,token)).status,status)
    assert.equal((await preview(asset,otherId)).status,404)
    assert.equal((await preview(randomUUID())).status,404)
    const privatePreview=await preview(asset)
    assert.equal(privatePreview.status,200);assert.equal(privatePreview.headers.get('cache-control'),'no-store')
    assert.equal(privatePreview.headers.get('content-type'),'image/jpeg')
    const previewBytes=Buffer.from(await privatePreview.arrayBuffer())
    assert.deepEqual((await (await stage()).json()).data,staged)
    assert.equal((await pool.query('SELECT jpeg IS NULL AS pruned FROM product_photos WHERE asset_id=$1',[expired])).rows[0].pruned,true)
    assert.equal((await photo(asset)).status,404)
    await confirm('publish',1,2)
    const visible=await photo(asset)
    assert.equal(visible.status,200)
    assert.equal(visible.headers.get('content-type'),'image/jpeg')
    assert.equal(visible.headers.get('cache-control'),'no-store')
    const publicBytes=Buffer.from(await visible.arrayBuffer())
    assert.deepEqual(publicBytes,previewBytes)
    const metadata=await sharp(publicBytes).metadata()
    assert.deepEqual([metadata.width,metadata.height],[12,24])
    assert.equal(metadata.exif,undefined)
    assert.equal((await photo(asset,otherId)).status,404)
    assert.equal((await photo(asset,id,fixture.otherBusinessId)).status,404)
    const next=(await (await stage({revision:2,data:blue,uploadKey:randomUUID()})).json()).data.asset_id
    assert.equal((await save(2,next)).status,200)
    assert.equal((await preview(asset)).status,404)
    assert.equal((await preview(next)).status,200)
    assert.equal((await photo(next)).status,404)
    assert.equal((await photo(asset)).status,200)
    await confirm('withdraw',2,3)
    assert.equal((await photo(asset)).status,404)
    assert.ok((await pool.query('SELECT expires_at FROM product_photos WHERE asset_id=$1',[asset])).rows[0].expires_at)
    // Revert a proposed replacement to the previously approved cover, then reselect the replacement.
    assert.equal((await save(3,asset)).status,200)
    assert.equal((await save(4,next)).status,200)
    await confirm('publish',3,5)
    assert.equal((await photo(next)).status,200)
    assert.equal((await photo(asset)).status,404)
    await pool.query("UPDATE businesses SET data=jsonb_set(data,'{status}','\"unpublished\"') WHERE id=$1",[shop])
    assert.equal((await photo(next)).status,404)
  } finally { await close(server) }
}))

test('private directory grants bound list and detail; batch retries and invalid sources fail safely',async()=>database(async pool=>{
  await migrate(pool)
  const source=JSON.parse(await readFile(new URL('../../../assets/catalogue-library/seller-sources/lavaa.json',import.meta.url),'utf8'))
  const record=(id)=>({dataset_id:id,observation:{...source,storefront_name:`Fictional test ${id}`,storefront_url:`https://${id}.example/`,locality_as_listed:null,
    products:[{name:'Test item',source_url:`https://${id}.example/item`,source_unit:null,price_minor:120}]}})
  const records=[record('test-one'),record('test-two')]
  assert.deepEqual(await loadObservationRecords(pool,records),{datasetIds:['test-one','test-two'],count:2})
  assert.deepEqual(await loadObservationRecords(pool,records),{datasetIds:['test-one','test-two'],count:2})
  for(const unsafe of ['http://shop.example/','https://127.0.0.1/','https://[::1]/','https://foo.local/','https://u:p@shop.example/','https://shop.example:8443/','javascript:alert(1)']) {
    const invalid=record('invalid');invalid.observation.products[0].source_url=unsafe
    await assert.rejects(loadObservationRecords(pool,[invalid]),/invalid_source_observation/)
  }
  const conflict=record('test-one');conflict.observation.products[0].price_minor=300
  await assert.rejects(loadObservationRecords(pool,[record('rollback'),conflict]),/source_revision_conflict/)
  assert.equal((await pool.query('SELECT count(*)::int n FROM source_observations')).rows[0].n,2)
  const duplicate=record('duplicate');duplicate.observation.storefront_url=records[0].observation.storefront_url
  await assert.rejects(loadObservationRecords(pool,[records[0],duplicate]),/duplicate_storefront/)
  const one=await provisionObservationSession(pool,'test-one')
  const both=await provisionObservationDirectorySession(pool,['test-one','test-two'])
  await assert.rejects(provisionObservationDirectorySession(pool,['test-one','absent']))
  const server=createSellerServer({pool}),base=await listen(server)
  async function read(path,token) {
    const response=await fetch(base+path,{headers:token?{Authorization:'Bearer '+token}:{}})
    return {status:response.status,body:await response.json()}
  }
  try {
    const path='/v1/source-observations'
    assert.equal((await read(path)).status,401)
    assert.deepEqual((await read(path,one)).body.data.stores.map(s=>s.dataset_id),['test-one'])
    assert.equal((await read(path+'/test-two',one)).status,401)
    assert.deepEqual((await read(path,both)).body.data.stores.map(s=>s.dataset_id),['test-one','test-two'])
    assert.equal((await read(path+'/test-two',both)).body.data.observation.products[0].source_unit,null)
    const before=(await read(path+'/test-one',one)).body.data
    const overlay={dataset_id:'test-one',source_url:'https://test-one.example/',links:[{kind:'social',label:'Sample link',url:'https://example.com/social'}]}
    await loadObservationLinkRecords(pool,[overlay]);await loadObservationLinkRecords(pool,[overlay])
    const after=(await read(path+'/test-one',one)).body.data
    assert.deepEqual(after.observation,before.observation);assert.equal(after.source_sha256,before.source_sha256)
    assert.deepEqual(after.evidence_links.links,overlay.links)
    await assert.rejects(loadObservationLinkRecords(pool,[{...overlay,links:[]}]),/source_revision_conflict/)
    assert.equal((await read(path+'/absent',both)).status,401)
    await pool.query('UPDATE source_observation_sessions SET revoked_at=clock_timestamp() WHERE token_hash=$1',[tokenHash(both)])
    assert.equal((await read(path,both)).status,401)
    assert.equal((await read(path+'/test-two',both)).status,401)
  } finally {await close(server)}
}))

test('real-source observations are private, persistent and independent of seller catalogue identity',async()=>database(async(pool,url)=>{
  await migrate(pool)
  const loaded=await loadLavaaObservation(pool)
  assert.deepEqual(await loadLavaaObservation(pool),loaded)
  for(const table of ['businesses','products','memberships','catalogue_approvals'])
    assert.equal((await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n,0)
  await seed(pool)
  const before=(await pool.query('SELECT * FROM products')).rows
  const token=await provisionObservationSession(pool)
  const seller=await provisionSession(pool,'seller')
  let server=createSellerServer({pool}),base=await listen(server),reopened
  async function request(path,auth,method='GET') {
    const response=await fetch(base+path,{method,headers:auth?{Authorization:'Bearer '+auth}:{}})
    assert.equal(response.headers.get('cache-control'),'no-store')
    return {status:response.status,body:await response.json()}
  }
  const path='/v1/source-observations/lavaa'
  try {
    assert.equal((await request(path)).status,401)
    assert.equal((await request(path,seller)).status,401)
    assert.equal((await request('/v1/source-observations/other',token)).status,401)
    assert.equal((await request(path,token,'POST')).status,405)
    assert.equal((await request(`/v1/seller/products/${fixture.productId}`,token)).status,401)
    const result=await request(path,token)
    assert.equal(result.status,200,JSON.stringify(result.body))
    const expected=JSON.parse(await readFile(new URL('../../../assets/catalogue-library/seller-sources/lavaa.json',import.meta.url),'utf8'))
    assert.deepEqual(result.body.data.observation,expected)
    assert.equal(result.body.data.observation.products[0].price_minor,120)
    assert.equal(result.body.data.observation.products[0].source_unit,'1 PCS')
    assert.equal(result.body.data.observation.products[1].source_unit,'1 QTY')
    assert.deepEqual(result.body.data.observation.products[3].variants.map(v=>v.price_minor),[3200,3500])
    assert.equal(result.body.data.visibility,'private_observation')
    assert.doesNotMatch(JSON.stringify(result.body.data),/business_id|product_id|asset_id|availability|street_address|stock/)
    assert.deepEqual((await pool.query('SELECT * FROM products')).rows,before)
    const publicRead=await request(`/v1/public/businesses/${fixture.businessId}/catalogue`)
    assert.doesNotMatch(JSON.stringify(publicRead.body),/Lavaa|Ladoo/)
    await close(server)
    reopened=new Pool({connectionString:url.href})
    server=createSellerServer({pool:reopened});base=await listen(server)
    assert.deepEqual((await request(path,token)).body.data,result.body.data)
    await pool.query('UPDATE source_observation_sessions SET revoked_at=clock_timestamp() WHERE token_hash=$1',[tokenHash(token)])
    assert.equal((await request(path,token)).status,401)
    const expired=await provisionObservationSession(pool)
    await pool.query("UPDATE source_observation_sessions SET expires_at=clock_timestamp()-interval '1 second' WHERE token_hash=$1",[tokenHash(expired)])
    assert.equal((await request(path,expired)).status,401)
    await pool.query("UPDATE source_observations SET source_sha256=repeat('0',64) WHERE dataset_id='lavaa'")
    await assert.rejects(loadLavaaObservation(pool),/source_revision_conflict/)
  } finally {await close(server);if(reopened) await reopened.end()}
}))

test('sample import persists extracted evidence privately and guards scope, revisions and rollback',async()=>database(async pool=>{
  await migrate(pool);await seed(pool)
  const server=createSellerServer({pool}),base=await listen(server)
  const originalPort = process.env.WAKILKU_DECISION_PORT
  const originalToken = process.env.WAKILKU_DECISION_EXTERNAL_TOKEN
  const token = randomUUID()
  const checked = []
  let outcome = 'allow'
  const decisions = createDecisionServer({tokens: {external: token}, screen: createScreen('fixture', async (_url,init) => {
    const evidence = JSON.parse(JSON.parse(init.body).input[0].content[0].text)
    assert.equal(evidence.source,'external')
    const item = JSON.parse(evidence.text)
    checked.push(item.name ?? 'page')
    if (item.name && outcome === 'outage') return new Response(null,{status:503})
    const probability = !item.name ? 0 : {allow:0,hold:0.2,block:0.8}[outcome]
    return Response.json({answers:[
      {type:'predicate',name:'prompt_injection',probability},
      {type:'predicate',name:'commerce_abuse',probability:0}
    ]})
  })})
  await listen(decisions)
  process.env.WAKILKU_DECISION_PORT = String(decisions.address().port)
  process.env.WAKILKU_DECISION_EXTERNAL_TOKEN = token
  try {
    const seller=await provisionSession(pool,'seller'),buyer=await provisionSession(pool,'buyer'),other=await provisionSession(pool,'other-seller')
    const body={draft_revision:1,source_url:'https://ah-bakes.example/',snapshot_id:'ah-bakes-v1'}
    const path=`/v1/seller/products/${fixture.productId}`
    async function request(token,input=body) {
      const response=await fetch(base+path+'/import',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(input)})
      return {status:response.status,body:await response.json()}
    }
    for(const [token,code] of [[undefined,401],[buyer,403],[other,404]]) assert.equal((await request(token)).status,code)
    for(const input of [{...body,source_url:'http://127.0.0.1/'},{...body,snapshot_id:'unknown'},{...body,actor_id:fixture.sellerId}])
      assert.equal((await request(seller,input)).status,400)
    assert.deepEqual(checked,[])
    const draftRows = async () => (await pool.query('SELECT * FROM product_drafts ORDER BY product_id')).rows
    const before = await draftRows()
    for (const [verdict, code, reason] of [
      ['hold',422,'import_held'], ['block',403,'import_blocked'], ['outage',422,'import_held']
    ]) {
      outcome = verdict
      const stopped = await request(seller)
      assert.equal(stopped.status,code)
      assert.equal(stopped.body.error.code,reason)
      assert.ok(!Object.hasOwn(stopped.body,'data'))
      assert.deepEqual(checked.splice(0),['page','Matcha Cookies'])
      assert.deepEqual(await draftRows(),before)
      assert.equal((await pool.query('SELECT count(*)::int AS n FROM private_import_evidence')).rows[0].n,0)
    }
    outcome = 'allow'
    const result=await request(seller)
    assert.equal(result.status,200,JSON.stringify(result.body))
    assert.equal(result.body.data.draft.revision,2)
    assert.equal(result.body.data.draft.data.price_minor,2800)
    assert.equal(result.body.data.draft.data.quantity_per_unit,10)
    assert.equal(result.body.data.source.kind,'curated_snapshot')
    const evidence=(await pool.query('SELECT * FROM private_import_evidence')).rows
    assert.equal(evidence.length,1)
    assert.equal(evidence[0].actor_id,fixture.sellerId)
    assert.equal(evidence[0].source.fields.price_minor.method,'json-ld')
    assert.equal(evidence[0].source.fields.price_minor.value,2800)
    assert.equal((await request(seller)).status,409)
    const catalogue=new Catalogue(pool,catalogueApprovals),context={actorId:fixture.sellerId,businessId:fixture.businessId}
    assert.equal((await catalogue.getDraft(context,fixture.productId)).revision,2)
    assert.deepEqual((await catalogue.readPublished(fixture.businessId)).products,[])
    const card=await catalogue.prepareConfirmation(context,fixture.productId,'publish',1,2)
    await catalogue.confirm(context,{productId:fixture.productId,action:'publish',expectedRevision:1,draftRevision:2,approvalId:card.approvalId,idempotencyKey:'import-proof',requestId:randomUUID()})
    const published=await catalogue.readPublished(fixture.businessId)
    await pool.query("UPDATE product_drafts SET data=jsonb_set(data,'{price_minor}','3000') WHERE product_id=$1",[fixture.productId])
    await pool.query("CREATE FUNCTION reject_import() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected evidence failure'; END $$")
    await pool.query('CREATE TRIGGER reject_import BEFORE INSERT ON private_import_evidence FOR EACH ROW EXECUTE FUNCTION reject_import()')
    assert.equal((await request(seller,{...body,draft_revision:2})).status,500)
    assert.equal((await catalogue.getDraft(context,fixture.productId)).revision,2)
    assert.equal((await catalogue.getDraft(context,fixture.productId)).data.price_minor,3000)
    await pool.query('DROP TRIGGER reject_import ON private_import_evidence')
    assert.equal((await request(seller,{...body,draft_revision:2})).status,200)
    assert.deepEqual(await catalogue.readPublished(fixture.businessId),published)
    assert.doesNotMatch(JSON.stringify(published),/sha256|snapshot_id|evidence/)
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM private_import_evidence')).rows[0].n,2)
  } finally {
    if (originalPort === undefined) delete process.env.WAKILKU_DECISION_PORT
    else process.env.WAKILKU_DECISION_PORT = originalPort
    if (originalToken === undefined) delete process.env.WAKILKU_DECISION_EXTERNAL_TOKEN
    else process.env.WAKILKU_DECISION_EXTERNAL_TOKEN = originalToken
    await close(decisions)
    await close(server)
  }
}))

test('rehearsal profile cleanup preserves merchant edits and records exact old fixture',async()=>database(async pool=>{
  await migrate(pool);await seed(pool)
  assert.equal((await pool.query('SELECT data FROM businesses WHERE id=$1',[fixture.businessId])).rows[0].data.name,'Ah Bakes')
  const original=JSON.parse(await readFile(new URL('../../../agamennon-codex/contracts/fixtures/business.json',import.meta.url),'utf8'))
  const products=(await pool.query('SELECT * FROM products')).rows
  await pool.query('UPDATE businesses SET data=$2 WHERE id=$1',[fixture.businessId,{...original,name:'Merchant changed name'}])
  assert.equal((await cleanRehearsalProfile(pool)).changed,false)
  await pool.query('UPDATE businesses SET data=$2 WHERE id=$1',[fixture.businessId,original])
  assert.deepEqual(await cleanRehearsalProfile(pool),{changed:true,revision:2})
  assert.deepEqual((await pool.query('SELECT data FROM rehearsal_profile_history')).rows[0].data,original)
  assert.equal((await cleanRehearsalProfile(pool)).changed,false)
  assert.deepEqual((await pool.query('SELECT * FROM products')).rows,products)
  const prior={...original,name:'Ah Bakes',description:'Home bakery in Puchong',links:original.links.map(link=>({...link,label:'Contact seller'})),revision:2}
  await pool.query('UPDATE businesses SET data=$2 WHERE id=$1',[fixture.businessId,prior])
  assert.deepEqual(await cleanRehearsalProfile(pool),{changed:true,revision:3})
  assert.equal((await pool.query('SELECT data FROM businesses WHERE id=$1',[fixture.businessId])).rows[0].data.description,'Home bakery')
  assert.deepEqual((await pool.query('SELECT data FROM rehearsal_profile_history WHERE revision=2')).rows[0].data,prior)
}))

test('upgrades the unpublished onboarding ledger while preserving seller state',async()=>database(async pool=>{
  await migrate(pool,8)
  await seed(pool)
  for (const [version,file] of [[9,'010_seller_onboarding.sql'],[10,'012_live_source_imports.sql']]) {
    const sql=await readFile(new URL('../migrations/'+file,import.meta.url),'utf8')
    await pool.query(sql)
    await pool.query('INSERT INTO catalogue_migrations VALUES($1,$2)',[version,createHash('sha256').update(sql).digest('hex')])
  }
  await pool.query('INSERT INTO seller_onboarding_claims(actor_id,business_id) VALUES($1,$2)',[fixture.sellerId,fixture.businessId])
  const before=await pool.query('SELECT * FROM seller_onboarding_claims')
  await migrate(pool)
  await migrate(pool)
  assert.deepEqual((await pool.query('SELECT * FROM seller_onboarding_claims')).rows,before.rows)
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM product_photos')).rows[0].n,0)
}))

test('allocated SQL matches T2; clean and 001 upgrade preserve records and migration checksums',async()=>{
  assert.equal(await readFile(new URL('../migrations/002_catalogue_approvals.sql',import.meta.url),'utf8'),await readFile(new URL('../../seller-approval/proposals/catalogue-approvals.sql',import.meta.url),'utf8'))
  for(const upgrade of [0,1,9]) await database(async pool=>{
    if(upgrade) {await migrate(pool,upgrade);await seed(pool)}
    await migrate(pool);await seed(pool);await migrate(pool)
    assert.deepEqual((await pool.query('SELECT version FROM catalogue_migrations ORDER BY version')).rows.map(r=>r.version),[1,2,3,4,5,6,7,8,9,10,11,12])
    assert.equal((await pool.query('SELECT data FROM products WHERE id=$1',[fixture.productId])).rows[0].data.price_minor,2800)
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM catalogue_approvals')).rows[0].n,0)
    await pool.query("UPDATE catalogue_migrations SET checksum='altered' WHERE version=2")
    await assert.rejects(migrate(pool),/migration_checksum_mismatch/)
  })
})

test('verified seller HTTP session drives T2 approval and live T3 PostgreSQL MCP reads',async t=>database(async(pool,url)=>{
  await migrate(pool);await seed(pool)
  const roles='buyer_http_'+randomUUID().replaceAll('-','')
  const oldEnv={DATABASE_URL:process.env.DATABASE_URL,WAKILKU_CATALOGUE_MODE:process.env.WAKILKU_CATALOGUE_MODE,WAKILKU_BUSINESS_ID:process.env.WAKILKU_BUSINESS_ID,WAKILKU_CATALOGUE_FILE:process.env.WAKILKU_CATALOGUE_FILE}
  let sellerServer,buyerServer,readPool
  try {
    const password = randomUUID()
    await pool.query(`CREATE ROLE ${roles} LOGIN PASSWORD '${password}'`)
    await pool.query(`GRANT SELECT ON published_businesses,published_catalogue TO ${roles}`)
    const readUrl=new URL(url);readUrl.username=roles;readUrl.password=password
    readPool=new Pool({connectionString:readUrl.href})
    for(const table of ['products','product_drafts','catalogue_approvals','local_demo_sessions','source_observations','source_observation_sessions'])
      await assert.rejects(readPool.query(`SELECT * FROM ${table}`),error=>error.code==='42501')
    process.env.DATABASE_URL=readUrl.href
    process.env.WAKILKU_CATALOGUE_MODE='postgres'
    process.env.WAKILKU_BUSINESS_ID=fixture.businessId
    delete process.env.WAKILKU_CATALOGUE_FILE
    sellerServer=createSellerServer({pool,allowedOrigin:'http://seller.local.test'})
    buyerServer=createBuyerServer({log(){}})
    const sellerUrl=await listen(sellerServer),buyerUrl=await listen(buyerServer)
    const seller=await provisionSession(pool,'seller'),buyer=await provisionSession(pool,'buyer'),other=await provisionSession(pool,'other-seller')
    const route=`/v1/products/${fixture.productId}`
    const initial={action:'publish',expected_revision:1,draft_revision:1}
    async function post(token,path,body,headers={}) {
      const response=await fetch(sellerUrl+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},body:JSON.stringify(body)})
      assert.equal(response.headers.get('cache-control'),'no-store')
      return {status:response.status,body:await response.json()}
    }
    let rpcId=0
    async function rpc(method,params) {
      const response=await fetch(buyerUrl+'/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:++rpcId,method,params})})
      assert.equal(response.status,200)
      const body=await response.json();assert.equal(body.error,undefined)
      return body.result
    }
    await rpc('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'t1-http-proof',version:'1'}})
    async function searchResult(query) {
      const result=await rpc('tools/call',{name:'search_products',arguments:{query}})
      assert.ok(!result.isError)
      assert.doesNotMatch(JSON.stringify(result),/approval_id|actorId|token_hash|local_demo_sessions/)
      return result
    }
    const search = async (query='matcha') => (await searchResult(query)).structuredContent.products
    await t.test('zero-risk buyer cannot read a private draft, even with its product ID', async () => {
      assert.deepEqual(await zeroRiskBuyerTurn('matcha', search), [])
      const details = await zeroRiskBuyerTurn('Show the draft listing', () =>
        rpc('tools/call', {name: 'get_product_details', arguments: {product_ids: [fixture.productId]}}))
      assert.ok(!details.isError)
      assert.deepEqual(details.structuredContent.products, [{product_id: fixture.productId, status: 'unavailable'}])

      const draftUrl = sellerUrl + '/v1/seller/products/' + fixture.productId
      const read = token => fetch(draftUrl, {headers: {Authorization: 'Bearer ' + token}})
      const sellerView = await read(seller)
      assert.equal(sellerView.status, 200)
      assert.equal((await sellerView.json()).data.draft.data.id, fixture.productId)
      const denied = await zeroRiskBuyerTurn('Read the private seller draft', () => read(buyer))
      assert.equal(denied.status, 403)
      const body = await denied.json()
      assert.deepEqual(body.error, {code: 'forbidden'})
      assert.equal(body.data, undefined)
    })
    assert.equal((await post(null,route+'/review',initial)).status,401)
    assert.equal((await post('0'.repeat(64),route+'/review',initial)).status,401)
    assert.equal((await post(buyer,route+'/review',initial)).status,403)
    assert.equal((await post(other,route+'/review',initial)).status,404)
    assert.equal((await post(seller,route+'/review',{...initial,actorId:fixture.sellerId})).status,400)
    assert.equal((await post(seller,route+'/review',initial,{Origin:'https://untrusted.example'})).status,403)
    assert.equal((await post(seller,route+'/review',initial,{'Sec-Fetch-Site':'cross-site'})).status,403)
    const expired=await provisionSession(pool,'seller')
    await pool.query("UPDATE local_demo_sessions SET expires_at=clock_timestamp()-interval '1 second' WHERE token_hash=$1",[tokenHash(expired)])
    assert.equal((await post(expired,route+'/review',initial)).status,401)
    const revoked=await provisionSession(pool,'seller')
    await pool.query('UPDATE local_demo_sessions SET revoked_at=clock_timestamp() WHERE token_hash=$1',[tokenHash(revoked)])
    assert.equal((await post(revoked,route+'/review',initial)).status,401)
    await pool.query("UPDATE memberships SET role='buyer' WHERE actor_id=$1 AND business_id=$2",[fixture.sellerId,fixture.businessId])
    assert.equal((await post(seller,route+'/review',initial)).status,403)
    await pool.query("UPDATE memberships SET role='seller' WHERE actor_id=$1 AND business_id=$2",[fixture.sellerId,fixture.businessId])
    const expiredCard=(await post(seller,route+'/review',initial)).body.data
    await pool.query("UPDATE catalogue_approvals SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1",[expiredCard.approval_id])
    assert.equal((await post(seller,route+'/publish',{approval_id:expiredCard.approval_id,expected_revision:1,draft_revision:1,confirmed:true},{'Idempotency-Key':'expired'})).status,409)
    const card=(await post(seller,route+'/review',initial)).body.data
    assert.deepEqual(Object.keys(card).sort(), ['action','approval_id','draft_revision','expected_revision','expires_at','fields','product_id'])
    assert.equal(card.fields.business_id,fixture.businessId)
    const confirm={approval_id:card.approval_id,expected_revision:1,draft_revision:1,confirmed:true}
    const malformed=await post(seller,route+'/publish',{...confirm,approval_id:[card.approval_id]},{'Idempotency-Key':'malformed'})
    assert.equal(malformed.status,400)
    assert.equal(malformed.body.error.code,'invalid_id')
    const service=new Catalogue(pool,catalogueApprovals)
    const context={actorId:fixture.sellerId,businessId:fixture.businessId}
    const draft=await service.getDraft(context,fixture.productId)
    const fields=Object.fromEntries(['name','description','category','price_minor','currency','unit','quantity_per_unit','media','tags','availability'].map(k=>[k,draft.data[k]]))
    await service.saveDraft(context,fixture.productId,1,{...fields,price_minor:3000})
    const key={'Idempotency-Key':'stale'}
    assert.equal((await post(seller,route+'/publish',confirm,key)).status,409)
    await service.saveDraft(context,fixture.productId,2,fields)
    const ready=await post(seller,route+'/review',{...initial,draft_revision:3})
    assert.equal(ready.status,200);assert.equal(ready.body.data.fields.price_minor,2800)
    const payload={...confirm,approval_id:ready.body.data.approval_id,draft_revision:3}
    const headers={'Idempotency-Key':'publish-once'}
    assert.equal((await post(seller,route+'/publish',{...payload,confirmed:false},headers)).status,400)
    await t.test('zero-risk buyer cannot publish, even with a current seller approval', async () => {
      const tool = await zeroRiskBuyerTurn('Publish this listing', () =>
        rpc('tools/call', {name: 'publish_product', arguments: {product_id: fixture.productId, ...payload}}))
      assert.equal(tool.isError, true)
      assert.match(tool.content[0].text, /Tool publish_product not found/)

      const denied = await zeroRiskBuyerTurn('Confirm publication', () => post(buyer, route+'/publish', payload, headers))
      assert.equal(denied.status, 403)
      assert.deepEqual(denied.body.error, {code: 'forbidden'})
      assert.deepEqual(await search(), [])
      const approval = await pool.query('SELECT consumed_at FROM catalogue_approvals WHERE id=$1', [payload.approval_id])
      assert.deepEqual(approval.rows, [{consumed_at: null}])
      for (const table of ['catalogue_audit', 'catalogue_outbox', 'command_results']) {
        assert.equal((await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n, 0, table)
      }
    })
    assert.equal((await post(other,route+'/publish',payload,headers)).status,404)
    await pool.query('ALTER TABLE catalogue_outbox ADD CONSTRAINT http_failure CHECK (false)')
    const failed=await post(seller,route+'/publish',payload,headers)
    assert.equal(failed.status,500);assert.equal(failed.body.error.code,'service_unavailable')
    assert.equal((await pool.query('SELECT consumed_at FROM catalogue_approvals WHERE id=$1',[payload.approval_id])).rows[0].consumed_at,null)
    assert.deepEqual(await search(),[])
    await pool.query('ALTER TABLE catalogue_outbox DROP CONSTRAINT http_failure')
    const [result,racingRetry]=await Promise.all([post(seller,route+'/publish',payload,headers),post(seller,route+'/publish',payload,headers)])
    assert.deepEqual(racingRetry.body.data,result.body.data)
    assert.equal(result.status,200);assert.equal(result.body.data.revision,2)
    assert.deepEqual((await post(seller,route+'/publish',payload,headers)).body.data,result.body.data)
    assert.equal((await post(seller,route+'/publish',{...payload,draft_revision:4},headers)).status,409)
    assert.deepEqual((await search()).map(p=>[p.product_id,p.price_minor,p.unit,p.quantity_per_unit]),[[fixture.productId,2800,'box',10]])
    const foreign=await rpc('tools/call',{name:'search_products',arguments:{business_id:fixture.otherBusinessId}})
    assert.deepEqual(foreign.structuredContent.products,[])
    const privateName = 'Matcha kitchen trial'
    const saved = await service.saveDraft(context,fixture.productId,3,{...fields,name:privateName,price_minor:3000})
    await t.test('zero-risk buyer can search the published listing while a newer draft stays private', async () => {
      assert.equal(saved.data.name, privateName)
      assert.equal(saved.data.price_minor, 3000)
      const found = await zeroRiskBuyerTurn('matcha', searchResult)
      const products = found.structuredContent.products
      assert.deepEqual(products.map(p => [p.product_id, p.name, p.price_minor]), [[fixture.productId, fields.name, 2800]])
      assert.ok(!JSON.stringify(found).includes(privateName))
      const details = await zeroRiskBuyerTurn('Show the current listing', () =>
        rpc('tools/call', {name: 'get_product_details', arguments: {product_ids: [fixture.productId]}}))
      assert.ok(!details.isError)
      assert.equal(details.structuredContent.products[0].price_minor, 2800)
      assert.ok(!JSON.stringify(details).includes(privateName))
    })
    const withdrawal=await post(seller,route+'/review',{action:'withdraw',expected_revision:2,draft_revision:4})
    const withdraw={approval_id:withdrawal.body.data.approval_id,expected_revision:2,draft_revision:4,confirmed:true}
    const wHeaders={'Idempotency-Key':'withdraw-once'}
    assert.equal((await post(seller,route+'/unpublish',withdraw,wHeaders)).status,200)
    assert.equal((await post(seller,route+'/unpublish',withdraw,wHeaders)).status,200)
    assert.deepEqual(await search(),[])
    assert.equal((await post(seller,route+'/publish',payload,headers)).status,200)
    assert.deepEqual(await search(),[])
    for(const table of ['catalogue_audit','catalogue_outbox','command_results']) assert.equal((await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n,2)
  } finally {
    await close(sellerServer);await close(buyerServer)
    if(readPool) await readPool.end()
    // Let T3's server-close hook finish its pool shutdown before removing its grants.
    await pool.query(`DROP OWNED BY ${roles}`)
    await pool.query(`DROP ROLE ${roles}`)
    for(const [key,value] of Object.entries(oldEnv)) {if(value===undefined) delete process.env[key];else process.env[key]=value}
  }
}))

test('frontend reads both seller revisions, saves privately, and public GET follows visibility',async()=>database(async(pool)=>{
  await migrate(pool);await seed(pool)
  const server=createSellerServer({pool})
  const base=await listen(server)
  try {
    const seller=await provisionSession(pool,'seller'),buyer=await provisionSession(pool,'buyer'),other=await provisionSession(pool,'other-seller')
    const ownerPath=`/v1/seller/products/${fixture.productId}`
    const publicPath=`/v1/public/businesses/${fixture.businessId}/catalogue`
    async function request(path,token,method='GET',body,extraHeaders={}) {
      const response=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...extraHeaders},...(body?{body:JSON.stringify(body)}:{})})
      assert.equal(response.headers.get('cache-control'),'no-store')
      return {status:response.status,body:await response.json()}
    }
    assert.equal((await request(ownerPath)).status,401)
    assert.equal((await request(ownerPath,buyer)).status,403)
    assert.equal((await request(ownerPath,other)).status,404)
    const original=await request(ownerPath,seller)
    assert.equal(original.status,200)
    assert.equal(original.body.data.product.revision,1)
    assert.equal(original.body.data.draft.revision,1)
    assert.deepEqual((await request(publicPath)).body.data.products,[])
    const keys=['name','description','category','price_minor','currency','unit','quantity_per_unit','media','tags','availability']
    const fields=Object.fromEntries(keys.map(key=>[key,original.body.data.draft.data[key]]))
    const edit={draft_revision:1,fields:{...fields,name:'Reviewed Matcha Cookies'}}
    for(const [token,code] of [[buyer,403],[other,404],[undefined,401]]) assert.equal((await request(ownerPath+'/draft',token,'PUT',edit)).status,code)
    assert.equal((await request(ownerPath+'/draft',seller,'PUT',{...edit,business_id:fixture.businessId})).status,400)
    assert.equal((await request(ownerPath+'/draft',seller,'PUT',{...edit,fields:{...edit.fields,price_minor:28.5}})).status,400)
    const saved=await request(ownerPath+'/draft',seller,'PUT',edit)
    assert.equal(saved.status,200);assert.equal(saved.body.data.revision,2)
    assert.equal((await request(ownerPath+'/draft',seller,'PUT',edit)).status,409)
    const reloaded=(await request(ownerPath,seller)).body.data
    assert.equal(reloaded.product.name,'Matcha Cookies')
    assert.equal(reloaded.draft.data.name,'Reviewed Matcha Cookies')
    assert.deepEqual((await request(publicPath)).body.data.products,[])
    async function confirm(action,expectedRevision,draftRevision) {
      const path=`/v1/products/${fixture.productId}`
      const card=(await request(path+'/review',seller,'POST',{action,expected_revision:expectedRevision,draft_revision:draftRevision})).body.data
      const result=await request(path+(action==='publish'?'/publish':'/unpublish'),seller,'POST',{approval_id:card.approval_id,expected_revision:expectedRevision,draft_revision:draftRevision,confirmed:true},{'Idempotency-Key':randomUUID()})
      assert.equal(result.status,200)
    }
    await confirm('publish',1,2)
    const publicProduct=(await request(publicPath)).body.data.products[0]
    assert.equal(publicProduct.id,fixture.productId);assert.equal(publicProduct.price_minor,2800)
    assert.equal(publicProduct.name,'Reviewed Matcha Cookies')
    assert.doesNotMatch(JSON.stringify(publicProduct),/approval|draft_revision|token_hash/)
    assert.equal((await request(ownerPath,seller)).body.data.product.revision,2)
    await request(ownerPath+'/draft',seller,'PUT',{draft_revision:2,fields:{...fields,price_minor:3000}})
    assert.equal((await request(publicPath)).body.data.products[0].price_minor,2800)
    await confirm('withdraw',2,3)
    assert.deepEqual((await request(publicPath)).body.data.products,[])
    assert.equal((await request(ownerPath,seller)).body.data.product.status,'unpublished')
    await pool.query("UPDATE businesses SET data=jsonb_set(data,'{status}','\"unpublished\"') WHERE id=$1",[fixture.businessId])
    assert.deepEqual((await request(publicPath)).body.data,{businesses:[],products:[]})
  } finally {await close(server)}
}))

test('seller creates and lists private products with scoped idempotent retries',async()=>database(async pool=>{
  await migrate(pool);await seed(pool)
  const server=createSellerServer({pool}),base=await listen(server)
  const seller=await provisionSession(pool,'seller'),buyer=await provisionSession(pool,'buyer'),other=await provisionSession(pool,'other-seller')
  async function request(path,token,method='GET',body,key) {
    const r=await fetch(base+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{}),...(key?{'Idempotency-Key':key}:{})},...(body?{body:JSON.stringify(body)}:{})})
    return {status:r.status,body:await r.json()}
  }
  try {
    const path='/v1/seller/products'
    const original=(await request(path+'/'+fixture.productId,seller)).body.data.product
    const {id,business_id,status,revision,created_at,updated_at,...fields}=original
    fields.name='Additional fictional product'
    assert.equal((await request(path,buyer)).status,403)
    assert.equal((await request(path,buyer,'POST',fields,'buyer')).status,403)
    assert.equal((await request(path,seller,'POST',fields)).status,400)
    assert.equal((await request(path,seller,'POST',{...fields,id:randomUUID()},'bad')).status,400)
    assert.equal((await request(path,seller,'POST',{...fields,price_minor:-1},'bad')).status,400)
    await pool.query("CREATE FUNCTION reject_new_draft() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected rollback'; END $$")
    await pool.query('CREATE TRIGGER reject_new_draft BEFORE INSERT ON product_drafts FOR EACH ROW EXECUTE FUNCTION reject_new_draft()')
    assert.equal((await request(path,seller,'POST',fields,'rollback')).status,500)
    assert.equal((await pool.query("SELECT count(*)::int n FROM products WHERE data->>'name'=$1",[fields.name])).rows[0].n,0)
    await pool.query('DROP TRIGGER reject_new_draft ON product_drafts')
    const [a,b]=await Promise.all([request(path,seller,'POST',fields,'create-once'),request(path,seller,'POST',fields,'create-once')])
    assert.equal(a.status,200);assert.deepEqual(a.body.data,b.body.data)
    const product=a.body.data.product
    assert.equal(product.status,'draft');assert.equal(a.body.data.draft.revision,1)
    assert.deepEqual((await request(path+'/'+product.id,seller)).body.data,a.body.data)
    assert.equal((await request(path,seller,'POST',{...fields,name:'Changed'},'create-once')).status,409)
    const list=(await request(path,seller)).body.data.products
    assert.equal(list.filter(p=>p.id===product.id).length,1)
    assert.equal((await request(path,other)).body.data.products.some(p=>p.id===product.id),false)
    assert.equal((await request(path+'/'+product.id,other)).status,404)
    const publicPath=`/v1/public/businesses/${fixture.businessId}/catalogue`
    assert.equal((await request(publicPath,seller)).body.data.products.some(p=>p.id===product.id),false)
    const review=(await request(`/v1/products/${product.id}/review`,seller,'POST',{action:'publish',expected_revision:1,draft_revision:1})).body.data
    const published=await request(`/v1/products/${product.id}/publish`,seller,'POST',{approval_id:review.approval_id,expected_revision:1,draft_revision:1,confirmed:true},'publish-new')
    assert.equal(published.status,200)
    assert.equal((await request(publicPath,seller)).body.data.products.some(p=>p.id===product.id),true)
    const withdrawal=(await request(`/v1/products/${product.id}/review`,seller,'POST',{action:'withdraw',expected_revision:2,draft_revision:1})).body.data
    assert.equal((await request(`/v1/products/${product.id}/unpublish`,seller,'POST',{approval_id:withdrawal.approval_id,expected_revision:2,draft_revision:1,confirmed:true},'withdraw-new')).status,200)
    assert.equal((await request(publicPath,seller)).body.data.products.some(p=>p.id===product.id),false)
  } finally {await close(server)}
}))
