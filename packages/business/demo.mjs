import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir,readFile,writeFile } from 'node:fs/promises'
import { localPool,migrate } from './dist/database.js'
import { Catalogue } from './dist/catalogue.js'
import { seed,fixture } from './dist/seed.js'
import { installTestApprovals,testApprovals } from './test-support/approvals.mjs'
const pool=localPool()
const context={actorId:fixture.sellerId,businessId:fixture.businessId}
const service=new Catalogue(pool,testApprovals)
const directory=new URL('./.demo/',import.meta.url)
const savedCommand=new URL('publish-command.json',directory)
const mode=process.argv[2]??'read'
try {
  if(mode==='publish') {
    await migrate(pool);await seed(pool);await installTestApprovals(pool)
    assert.equal((await service.readPublished(fixture.businessId)).products.length,0,'Use a fresh database for publish')
    const review=await service.prepareConfirmation(context,fixture.productId,'publish',1,1)
    const cmd={productId:fixture.productId,action:'publish',expectedRevision:1,draftRevision:1,approvalId:review.approvalId,idempotencyKey:'local-demo-publication',requestId:randomUUID()}
    await mkdir(directory,{recursive:true})
    await writeFile(savedCommand,JSON.stringify(cmd,null,2))
    await service.confirm(context,cmd)
  } else if(mode==='replay') {
    const cmd=JSON.parse(await readFile(savedCommand,'utf8'))
    const a=await service.confirm(context,cmd)
    const b=await service.confirm(context,cmd)
    assert.deepEqual(a,b)
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM catalogue_outbox')).rows[0].n,1)
  } else if(mode==='private-update') {
    const draft=await service.getDraft(context,fixture.productId)
    const keys=['name','description','category','price_minor','currency','unit','quantity_per_unit','media','tags','availability']
    const fields=Object.fromEntries(keys.map(k=>[k,draft.data[k]]));fields.price_minor=3000
    await service.saveDraft(context,fixture.productId,draft.revision,fields)
    assert.equal((await service.getDraft(context,fixture.productId)).data.price_minor,3000)
    assert.equal((await service.readPublished(fixture.businessId)).products[0].price_minor,2800)
  } else if(mode==='withdraw') {
    const draft=await service.getDraft(context,fixture.productId)
    const current=(await service.readPublished(fixture.businessId)).products[0]
    assert.ok(current,'Product must be published')
    const review=await service.prepareConfirmation(context,fixture.productId,'withdraw',current.revision,draft.revision)
    await service.confirm(context,{productId:fixture.productId,action:'withdraw',expectedRevision:current.revision,draftRevision:draft.revision,approvalId:review.approvalId,idempotencyKey:'local-demo-withdrawal',requestId:randomUUID()})
    assert.equal((await service.readPublished(fixture.businessId)).products.length,0)
  } else if(mode==='verify-published') {
    const product=(await service.readPublished(fixture.businessId)).products[0]
    assert.equal(product.id,fixture.productId);assert.equal(product.price_minor,2800);assert.equal(product.quantity_per_unit,10)
  } else if(mode!=='read') throw new Error('Use publish, read, replay, private-update, verify-published or withdraw')
  console.log(JSON.stringify({mode,catalogue:await service.readPublished(fixture.businessId),
    events:(await pool.query('SELECT event FROM catalogue_outbox ORDER BY created_at')).rows.map(row=>row.event)},null,2))
} finally {await pool.end()}
