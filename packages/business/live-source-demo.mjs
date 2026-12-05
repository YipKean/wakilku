// Explicit opt-in live read; never part of the deterministic regression suite.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {localPool,Pool,migrate} from './dist/database.js'
import {seedOnboarding,fixture} from './dist/seed.js'
import {provisionSession} from './local-session.mjs'
import {createSellerServer} from './seller-server.mjs'
const admin=localPool(),name='wakilku_live_'+randomUUID().replaceAll('-',''),url=new URL(process.env.DATABASE_URL);url.pathname='/'+name
let pool,server
try {
 await admin.query(`CREATE DATABASE ${name}`);pool=new Pool({connectionString:url.href});await migrate(pool);await seedOnboarding(pool)
 const token=await provisionSession(pool,'seller');server=createSellerServer({pool});server.listen(0,'127.0.0.1');await once(server,'listening')
 const base=`http://127.0.0.1:${server.address().port}`
 const request=async(path,body)=>{const res=await fetch(base+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const result=await res.json();assert.equal(res.status,200,JSON.stringify(result));return result.data}
 await request('/v1/seller/onboarding/claim',{})
 for(const source_url of ['https://shop.bohtea.com/product/cameronian-gold-blend-tea-leaves/','https://www.komugi.com.my/collections/whole-cake/products/black-forest']) {
  const preview=await request('/v1/seller/source-imports',{source_url});assert.equal(preview.status,'ready',JSON.stringify(preview))
  const candidate=preview.candidates[0]
  // These missing values are explicit test-operator answers, NOT extracted facts.
  const fields={...candidate.fields,description:candidate.fields.description??'',category:'test operator category',unit:'test operator unit',quantity_per_unit:1,currency:'MYR',availability:'unknown'}
  assert.notEqual(fields.price_minor,null)
  const selected=await request(`/v1/seller/source-imports/${preview.import_id}/select`,{candidate_index:0,fields,merchant:{name:preview.merchant.name.value,description:preview.merchant.description?.value??''}})
  assert.equal((await request(`/v1/seller/products/${selected.product_id}`)).draft.data.name,candidate.fields.name)
  const saved=await request(`/v1/seller/source-imports/${preview.import_id}`);assert.equal(saved.selected.product_id,selected.product_id)
  console.log(JSON.stringify({source_url,import_id:preview.import_id,product_id:selected.product_id,name:candidate.fields.name,price_minor:fields.price_minor,missing_fields:candidate.missing_fields,sha256:selected.source.sha256,public:false}))
 }
 assert.deepEqual(await request(`/v1/public/businesses/${fixture.businessId}/catalogue`),{businesses:[],products:[]})
 assert.equal((await pool.query("SELECT count(*)::int n FROM private_import_evidence WHERE source->>'kind'='public_url'")).rows[0].n,2)
 console.log('PASS: two unrelated live inputs persisted through authenticated HTTP; public catalogue empty; no publication or provider writes.')
} finally {if(server){server.closeAllConnections();await new Promise(r=>server.close(r))}if(pool)await pool.end();await admin.query(`DROP DATABASE IF EXISTS ${name}`);await admin.end()}
