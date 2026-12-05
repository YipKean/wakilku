import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {localPool,Pool,migrate} from '../dist/database.js'
import {seedOnboarding,fixture} from '../dist/seed.js'
import {createSellerServer} from '../seller-server.mjs'
import {provisionSession} from '../local-session.mjs'
import {extractDraft} from '../../../primitives/link-import/dist/extract.js'

async function run(check) {
 const admin=localPool(),name='wakilku_source_'+randomUUID().replaceAll('-',''),url=new URL(process.env.DATABASE_URL);url.pathname='/'+name
 let pool,server
 try {
  await admin.query(`CREATE DATABASE ${name}`);pool=new Pool({connectionString:url.href});await migrate(pool);await seedOnboarding(pool)
  const seller=await provisionSession(pool,'seller'),other=await provisionSession(pool,'other-seller'),buyer=await provisionSession(pool,'buyer')
  const sourceReader=async url=>url.includes('failure')?{status:'failed',reason:'timeout'}:extractDraft(url.includes('empty')?'<title>No offers</title>':`<script type="application/ld+json">${JSON.stringify({'@type':'Store',name:'Actual merchant',address:{streetAddress:'Private source street'},hasMap:'https://maps.google.com/maps?q=shop',hasOfferCatalog:{'@type':'Product',name:'Source tea',description:'Real source description',offers:{'@type':'Offer',priceCurrency:'MYR',price:'15.50'}}})}</script><a href="https://maps.google.com.evil.invalid/maps">unsafe map</a>`,url,async()=>'continue_untrusted')
  server=createSellerServer({pool,sourceReader});server.listen(0,'127.0.0.1');await once(server,'listening');const base=`http://127.0.0.1:${server.address().port}`
  const request=async(path,method='GET',body,token=seller,key)=>{const res=await fetch(base+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{}),...(key?{'Idempotency-Key':key}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:res.status,...await res.json()}}
  await check({pool,request,seller,other,buyer})
 } finally {if(server){server.closeAllConnections();await new Promise(r=>server.close(r))}if(pool)await pool.end();await admin.query(`DROP DATABASE IF EXISTS ${name}`);await admin.end()}
}
test('live-source entry point isolates evidence, selection, review and public release',async()=>run(async({pool,request,other,buyer})=>{
 const root='/v1/seller/source-imports',claim='/v1/seller/onboarding/claim'
 assert.equal((await request(root,'POST',{source_url:'https://tea.shop/products/tea'})).status,409)
 await request(claim,'POST',{})
 assert.equal((await request(root,'POST',{source_url:'https://example.com/'})).status,400)
 assert.equal((await request(root,'POST',{source_url:'https://tea.shop/'},buyer)).status,403)
 const failure=(await request(root,'POST',{source_url:'https://tea.shop/failure'})).data
 assert.equal(failure.status,'read_failed');assert.equal(failure.retryable,true);assert.equal(failure.source,null)
 assert.equal(failure.requested_url,'https://tea.shop/failure')
 assert.equal((await request(root+'/'+failure.import_id)).data.requested_url,failure.requested_url)
 const empty=(await request(root,'POST',{source_url:'https://tea.shop/empty'})).data
 assert.equal(empty.status,'no_offers');assert.deepEqual(empty.candidates,[])
 const preview=(await request(root,'POST',{source_url:'https://tea.shop/products/tea'})).data
 assert.equal(preview.status,'ready');assert.equal(preview.candidates[0].fields.price_minor,1550)
 assert.equal(preview.candidates[0].fields.quantity_per_unit,null)
 assert.equal(preview.discovered_links.length,1);assert.equal(preview.discovered_links[0].kind,'maps')
 await request(claim,'POST',{},other)
 assert.equal((await request(root+'/'+preview.import_id,'GET',undefined,other)).status,404)
 const fields={...preview.candidates[0].fields,category:'tea',unit:'packet',quantity_per_unit:1,availability:'made_to_order'}
 const input={candidate_index:0,fields,merchant:{name:'Actual merchant',description:'Tea shop'}}
 const selected=await request(root+'/'+preview.import_id+'/select','POST',input)
 assert.equal(selected.status,200);const product=selected.data.product
 assert.notEqual(product.id,fixture.productId);assert.equal(product.description,'Real source description');assert.deepEqual(product.media,[])
 assert.equal((await request(root+'/'+preview.import_id+'/select','POST',input)).data.product_id,product.id)
 assert.equal((await request(root+'/'+preview.import_id+'/select','POST',{...input,fields:{...fields,price_minor:99}})).status,409)
 assert.equal((await request(root+'/'+preview.import_id)).data.selected.product_id,product.id)
 const publicPath=`/v1/public/businesses/${fixture.businessId}/catalogue`
 assert.deepEqual((await request(publicPath)).data,{businesses:[],products:[]})
 const progress=(await request(claim)).data.products.find(p=>p.product_id===product.id)
 assert.equal(progress.import.source.kind,'public_url');assert.equal(progress.import.source.product_title,'Source tea')
 assert.equal(progress.import.source.import_id,preview.import_id)
 assert.equal((await request(root+'/'+progress.import.source.import_id)).data.selected.product_id,product.id)
 assert.equal((await request(root+'/'+progress.import.source.import_id,'GET',undefined,other)).status,404)
 assert.deepEqual(progress.import.retained_fields,[])
 const selection={product_id:product.id,expected_business_revision:1,expected_revision:1,draft_revision:1,profile_draft_revision:1}
 const card=(await request('/v1/seller/onboarding/review','POST',selection)).data
 assert.equal(card.business.name,'Actual merchant');assert.deepEqual(card.business.links,[]);assert.equal(card.business.service_area,undefined)
 assert.ok(!card.business.slug.includes('ah-bakes'));assert.equal(card.location_visibility,'private')
 const confirm={...selection,approval_id:card.approval_id,confirmed:true}
 assert.equal((await request('/v1/seller/onboarding/confirm','POST',confirm,undefined,'release')).status,200)
 const published=(await request(publicPath)).data
 assert.equal(published.products.length,1);assert.equal(published.products[0].price_minor,1550)
 assert.equal(JSON.stringify(published).includes('Private source street'),false)
 const second=(await request(root,'POST',{source_url:'https://other.shop/products/tea'})).data
 assert.equal((await request(root+'/'+second.import_id+'/select','POST',{...input,merchant:null})).data.release_mode,'product')
 assert.deepEqual((await request(publicPath)).data,published)
 const stale=await request(`/v1/seller/products/${product.id}/draft`,'PUT',{draft_revision:999,fields})
 assert.equal(stale.status,409)
}))
