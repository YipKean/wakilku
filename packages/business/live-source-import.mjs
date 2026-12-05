import {randomUUID} from 'node:crypto'
import {importUrl} from '../../primitives/link-import/dist/fetch.js'
import {publicUrl} from '../../primitives/link-import/dist/source.js'
import {transaction} from './dist/database.js'
import {DomainError,digest,parseEditable,validate,uuid} from './dist/model.js'
import {exact} from './profile-links.mjs'

export function liveSourceUrl(raw) {
  const url=typeof raw==='string'&&raw.length<=2048&&publicUrl(raw)
  if(!url||url.protocol!=='https:'||/(^|\.)(example\.(com|net|org)|example|invalid|test)$/.test(url.hostname)) throw new DomainError('invalid_source_url')
  url.hash='';return url.href
}
async function authorize(tx,context) {
  const membership=(await tx.query('SELECT role FROM memberships WHERE actor_id=$1 AND business_id=$2 FOR SHARE',[context.actorId,context.businessId])).rows[0]
  if(membership?.role!=='seller') throw new DomainError('forbidden')
  if(!(await tx.query('SELECT 1 FROM seller_onboarding_claims WHERE actor_id=$1 AND business_id=$2',[context.actorId,context.businessId])).rowCount) throw new DomainError('onboarding_not_claimed')
}
function fieldsFor(product) {
  return {name:product.name.value,description:product.description?.value??null,category:null,
    price_minor:product.priceSen?.value??null,currency:product.priceSen?'MYR':null,unit:product.unit?.value??null,
    quantity_per_unit:null,media:[],tags:[],availability:'unknown'}
}
function previewResult(result,sourceUrl) {
  if(result.status==='failed') return {status:'read_failed',requested_url:sourceUrl,reason:result.reason,retryable:['timeout','network_error','http_429','http_503','http_502'].includes(result.reason),source:null,merchant:null,candidates:[],discovered_links:[],address_evidence:null}
  const draft=result.draft
  const source={kind:'public_url',url:draft.sourceUrl,sha256:digest(draft),merchant_title:(draft.businessName?.value??'').slice(0,160),observed_at:new Date().toISOString()}
  const candidates=draft.products.slice(0,30).map((product,index)=>{
    const fields=fieldsFor(product)
    return {candidate_index:index,fields,missing_fields:Object.keys(fields).filter(key=>fields[key]===null).concat('availability'),evidence:product}
  })
  return {status:candidates.length?'ready':'no_offers',reason:result.status==='needs_input'?result.reason:null,retryable:false,source,
    merchant:{name:draft.businessName??null,description:draft.description??null},candidates,
    discovered_links:[...draft.mapDestinations.map(link=>({kind:'maps',...link})),...draft.socialDestinations.map(link=>({kind:'social',...link})),...draft.orderingDestinations.map(link=>({kind:'contact',...link}))].slice(0,50),
    address_evidence:draft.address??null,warnings:draft.warnings,requested_url:sourceUrl}
}
export function liveSourceImports(pool,{readUrl=url=>importUrl(url,undefined,{discoverProducts:true})}={}) {
  return {
    async create(context,input) {
      exact(input,['source_url']);const url=liveSourceUrl(input.source_url)
      await transaction(pool,tx=>authorize(tx,context))
      const preview=previewResult(await readUrl(url),url)
      if(preview.source) liveSourceUrl(preview.source.url)
      const id=randomUUID()
      return transaction(pool,async tx=>{
        await authorize(tx,context)
        await tx.query('INSERT INTO seller_source_imports(id,actor_id,business_id,preview) VALUES($1,$2,$3,$4)',[id,context.actorId,context.businessId,preview])
        return {import_id:id,...preview,selected:null}
      })
    },
    async read(context,id) {
      uuid(id)
      return transaction(pool,async tx=>{
        await authorize(tx,context)
        const row=(await tx.query('SELECT preview,selected FROM seller_source_imports WHERE id=$1 AND actor_id=$2 AND business_id=$3',[id,context.actorId,context.businessId])).rows[0]
        if(!row) throw new DomainError('not_found')
        return {import_id:id,...row.preview,selected:row.selected}
      })
    },
    async select(context,id,input) {
      uuid(id);exact(input,['candidate_index','fields','merchant'])
      if(!Number.isSafeInteger(input.candidate_index)||input.candidate_index<0) throw new DomainError('invalid_candidate')
      const fields=parseEditable(input.fields),fingerprint=digest(input)
      if(fields.media.length) throw new DomainError('source_media_requires_owned_upload')
      return transaction(pool,async tx=>{
        await authorize(tx,context)
        const business=(await tx.query('SELECT data FROM businesses WHERE id=$1 FOR UPDATE',[context.businessId])).rows[0]?.data
        const row=(await tx.query('SELECT preview,selected,selection_fingerprint FROM seller_source_imports WHERE id=$1 AND actor_id=$2 AND business_id=$3 FOR UPDATE',[id,context.actorId,context.businessId])).rows[0]
        if(!row) throw new DomainError('not_found')
        if(row.selected) {if(row.selection_fingerprint!==fingerprint)throw new DomainError('idempotency_conflict');return row.selected}
        const candidate=row.preview.candidates[input.candidate_index]
        if(row.preview.status!=='ready'||!candidate) throw new DomainError('invalid_candidate')
        let merchant=null
        if(business.status!=='published') {
          exact(input.merchant,['name','description'])
          if(typeof input.merchant.name!=='string'||!input.merchant.name.trim()||input.merchant.name.length>160||typeof input.merchant.description!=='string'||input.merchant.description.length>2048) throw new DomainError('invalid_merchant')
          merchant={name:input.merchant.name.trim(),description:input.merchant.description}
        } else if(input.merchant!==null) throw new DomainError('published_profile_unchanged')
        const productId=randomUUID(),now=new Date().toISOString()
        const product={...fields,id:productId,business_id:context.businessId,status:'draft',revision:1,created_at:now,updated_at:now}
        validate('product',product)
        const source={...row.preview.source,product_title:candidate.fields.name.slice(0,160),import_id:id,
          imported_fields:Object.keys(fields).filter(key=>candidate.fields[key]!==null&&JSON.stringify(candidate.fields[key])===JSON.stringify(fields[key])&&!['media','tags','availability'].includes(key)),
          retained_fields:[],seller_supplied_fields:Object.keys(fields).filter(key=>candidate.fields[key]===null||JSON.stringify(candidate.fields[key])!==JSON.stringify(fields[key])),
          missing_fields:fields.availability==='unknown'?['availability']:[],merchant_proposal:merchant,candidate_index:input.candidate_index}
        await tx.query('INSERT INTO products(id,business_id,data) VALUES($1,$2,$3)',[productId,context.businessId,product])
        await tx.query('INSERT INTO product_drafts(product_id,revision,data) VALUES($1,1,$2)',[productId,product])
        await tx.query('INSERT INTO private_import_evidence(product_id,draft_revision,business_id,actor_id,source) VALUES($1,1,$2,$3,$4)',[productId,context.businessId,context.actorId,source])
        const selected={product_id:productId,product,draft:{revision:1,data:product},source,release_mode:business.status==='published'?'product':'onboarding'}
        await tx.query('UPDATE seller_source_imports SET selected=$2,selection_fingerprint=$3 WHERE id=$1',[id,selected,fingerprint])
        return selected
      })
    }
  }
}
