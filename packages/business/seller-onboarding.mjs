import {randomUUID} from 'node:crypto'
import {transaction} from './dist/database.js'
import {DomainError,digest,revision,uuid,validate} from './dist/model.js'
import {exact,parseLinkDraft} from './profile-links.mjs'
import {catalogueApprovals} from '../seller-approval/approvals.mjs'

const releaseKeys=['product_id','expected_business_revision','expected_revision','draft_revision','profile_draft_revision']
const imported=['name','price_minor','unit']
const retained=['description','category','currency','quantity_per_unit','media','tags','availability']
async function authorize(tx,context) {
  const row=(await tx.query('SELECT role FROM memberships WHERE actor_id=$1 AND business_id=$2 FOR SHARE',[context.actorId,context.businessId])).rows[0]
  if(row?.role!=='seller') throw new DomainError('forbidden')
}
function progress(row) {
  const missing_fields=row.draft_data.availability==='unknown'?['availability']:[]
  let sourceImport=null
  if(row.source) {
    const {kind,snapshot_id,url,sha256,merchant_title,product_title,observed_at}=row.source
    const known=kind==='curated_snapshot'&&snapshot_id==='ah-bakes-v1'
    sourceImport={draft_revision:row.import_revision,matches_current_draft:row.import_revision===row.draft_revision,
      source:{kind,snapshot_id,url,sha256,merchant_title,product_title,observed_at,...(kind==='public_url'?{import_id:row.source.import_id}:{})},imported_fields:row.source.imported_fields??(known?imported:null),
      retained_fields:row.source.retained_fields??(known?retained:null),seller_supplied_fields:row.source.seller_supplied_fields??null,missing_fields:row.source.missing_fields??null}
  }
  return {product_id:row.product_id,status:row.product_data.status,expected_revision:row.product_data.revision,
    draft_revision:row.draft_revision,missing_fields,import:sourceImport}
}
async function readState(tx,context) {
  const business=(await tx.query('SELECT data FROM businesses WHERE id=$1',[context.businessId])).rows[0]?.data
  if(!business) throw new DomainError('not_found')
  const claim=(await tx.query('SELECT claimed_at FROM seller_onboarding_claims WHERE actor_id=$1 AND business_id=$2',[context.actorId,context.businessId])).rows[0]
  const profile=(await tx.query('SELECT revision FROM business_link_drafts WHERE business_id=$1',[context.businessId])).rows[0]
  const rows=await tx.query(`SELECT p.id product_id,p.data product_data,d.revision draft_revision,d.data draft_data,e.draft_revision import_revision,e.source
    FROM products p JOIN product_drafts d ON d.product_id=p.id
    LEFT JOIN LATERAL (SELECT draft_revision,source FROM private_import_evidence
      WHERE product_id=p.id AND business_id=p.business_id AND draft_revision<=d.revision ORDER BY draft_revision DESC LIMIT 1) e ON true
    WHERE p.business_id=$1 ORDER BY p.id`,[context.businessId])
  return {business_id:context.businessId,business:{id:business.id,status:business.status,revision:business.revision},
    claimed:!!claim,claimed_at:claim?.claimed_at.toISOString()??null,profile_draft_revision:profile?.revision??1,products:rows.rows.map(progress)}
}
function parseRelease(input,confirmation=false) {
  exact(input,confirmation?[...releaseKeys,'approval_id','confirmed']:releaseKeys)
  uuid(input.product_id)
  for(const field of releaseKeys.slice(1)) revision(input[field])
  if(confirmation) {uuid(input.approval_id);if(input.confirmed!==true) throw new DomainError('confirmation_required')}
}
async function releaseState(tx,context,input) {
  if(!(await tx.query('SELECT 1 FROM seller_onboarding_claims WHERE actor_id=$1 AND business_id=$2',[context.actorId,context.businessId])).rows.length)
    throw new DomainError('onboarding_not_claimed')
  const business=(await tx.query('SELECT data FROM businesses WHERE id=$1 FOR UPDATE',[context.businessId])).rows[0]?.data
  const products=(await tx.query('SELECT data FROM products WHERE business_id=$1 ORDER BY id FOR UPDATE',[context.businessId])).rows.map(row=>row.data)
  const current=products.find(product=>product.id===input.product_id)
  if(!business||!current) throw new DomainError('not_found')
  const draft=(await tx.query('SELECT revision,data FROM product_drafts WHERE product_id=$1',[input.product_id])).rows[0]
  const profile=(await tx.query('SELECT revision,links,location_visibility FROM business_link_drafts WHERE business_id=$1',[context.businessId])).rows[0]
    ??{revision:1,links:business.links,location_visibility:'private'}
  if(business.revision!==input.expected_business_revision||current.revision!==input.expected_revision||draft?.revision!==input.draft_revision||profile.revision!==input.profile_draft_revision)
    throw new DomainError('revision_conflict')
  if(!['draft','unpublished'].includes(business.status)||!['draft','pending_review','unpublished'].includes(current.status)) throw new DomainError('onboarding_already_released')
  if(products.some(product=>product.id!==input.product_id&&product.status==='published')) throw new DomainError('onboarding_unreviewed_publication')
  const evidence=(await tx.query('SELECT draft_revision,source FROM private_import_evidence WHERE product_id=$1 AND business_id=$2 AND draft_revision<=$3 ORDER BY draft_revision DESC LIMIT 1',[input.product_id,context.businessId,draft.revision])).rows[0]
  const live=evidence?.source?.kind==='public_url'&&evidence.source.merchant_proposal
  const sample=evidence?.source?.kind==='curated_snapshot'&&evidence.source.snapshot_id==='ah-bakes-v1'&&evidence.source.url==='https://ah-bakes.example/'
  if((!live&&!sample)||!/^[a-f0-9]{64}$/.test(evidence?.source?.sha256??'')) throw new DomainError('onboarding_import_required')
  if(draft.data.availability==='unknown') throw new DomainError('onboarding_incomplete')
  parseLinkDraft({draft_revision:profile.revision,links:profile.links,location_visibility:profile.location_visibility})
  for(const media of draft.data.media) {
    if(!(await tx.query('SELECT id FROM owned_assets WHERE id=$1 AND business_id=$2 FOR SHARE',[media.asset_id,context.businessId])).rows.length) throw new DomainError('asset_not_owned')
  }
  const businessFields={...business,links:profile.links},productFields=draft.data
  if(live) {
    businessFields.name=evidence.source.merchant_proposal.name
    businessFields.description=evidence.source.merchant_proposal.description
    delete businessFields.service_area
    businessFields.slug=(businessFields.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60)||'shop')+'-'+business.id.slice(0,8)
    // Links from another merchant must never carry into a new source identity.
    businessFields.links=[]
  }
  validate('business',businessFields);validate('product',productFields)
  const binding={...context,action:'release_onboarding',...input,
    contentDigest:digest({business:businessFields,product:productFields,location_visibility:profile.location_visibility,evidence})}
  return {businessFields,productFields,current,binding,previousLinks:business.links,location_visibility:profile.location_visibility,evidence}
}
export function sellerOnboarding(pool) {
  return {
    async claim(context,input,write=false) {
      if(write) exact(input,[])
      return transaction(pool,async tx=>{
        await authorize(tx,context)
        if(write) await tx.query('INSERT INTO seller_onboarding_claims(actor_id,business_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[context.actorId,context.businessId])
        return readState(tx,context)
      })
    },
    async review(context,input) {
      parseRelease(input)
      return transaction(pool,async tx=>{
        await authorize(tx,context)
        const state=await releaseState(tx,context,input)
        const approval=await catalogueApprovals.issue(tx,state.binding)
        return {...input,business_id:context.businessId,approval_id:approval.approvalId,expires_at:approval.expiresAt,business:state.businessFields,product:state.productFields,location_visibility:state.location_visibility,import:state.evidence}
      })
    },
    async confirm(context,input,key,requestId) {
      parseRelease(input,true);uuid(requestId)
      if(typeof key!=='string'||!key.length||key.length>200) throw new DomainError('idempotency_key_required')
      const selection=Object.fromEntries(releaseKeys.map(field=>[field,input[field]])),fingerprint=digest(input),action='release_onboarding'
      return transaction(pool,async tx=>{
        await authorize(tx,context)
        await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[JSON.stringify([context.actorId,context.businessId,action,key])])
        const prior=(await tx.query('SELECT fingerprint,result FROM command_results WHERE actor_id=$1 AND business_id=$2 AND action=$3 AND idempotency_key=$4',[context.actorId,context.businessId,action,key])).rows[0]
        if(prior) {if(prior.fingerprint!==fingerprint) throw new DomainError('idempotency_conflict');validate('business',prior.result.business);validate('product',prior.result.product);return prior.result}
        const state=await releaseState(tx,context,selection)
        await catalogueApprovals.consume(tx,input.approval_id,state.binding)
        const business={...state.businessFields,status:'published',revision:state.businessFields.revision+1}
        const product={...state.productFields,status:'published',revision:state.current.revision+1,updated_at:new Date().toISOString()}
        validate('business',business);validate('product',product)
        await tx.query('UPDATE businesses SET data=$2 WHERE id=$1',[context.businessId,business])
        await tx.query('UPDATE products SET data=$2 WHERE id=$1',[product.id,product])
        await tx.query('INSERT INTO business_profile_audit(id,actor_id,business_id,revision,request_id,before_links,after_links) VALUES($1,$2,$3,$4,$5,$6,$7)',
          [randomUUID(),context.actorId,context.businessId,business.revision,requestId,JSON.stringify(state.previousLinks),JSON.stringify(business.links)])
        await tx.query('INSERT INTO catalogue_audit(id,actor_id,business_id,product_id,action,outcome,revision,request_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
          [randomUUID(),context.actorId,context.businessId,product.id,'publish','allow',product.revision,requestId])
        for(const [event_type,data] of [['business.published.v1',{revision:business.revision}],['product.published.v1',{product_id:product.id,revision:product.revision}]]) {
          const event={event_id:randomUUID(),event_type,schema_version:1,source:'business-service',occurred_at:product.updated_at,business_id:context.businessId,correlation_id:requestId,data}
          validate('event',event);await tx.query('INSERT INTO catalogue_outbox(event_id,event) VALUES($1,$2)',[event.event_id,event])
        }
        const result={business,product}
        await tx.query('INSERT INTO command_results VALUES($1,$2,$3,$4,$5,$6)',[context.actorId,context.businessId,action,key,fingerprint,result])
        return result
      })
    }
  }
}
