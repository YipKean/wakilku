import {randomUUID} from 'node:crypto'
import {transaction} from './dist/database.js'
import {DomainError,digest,revision,uuid,validate} from './dist/model.js'
import {catalogueApprovals} from '../seller-approval/approvals.mjs'
import {parseLinkDraft,exact} from './profile-links.mjs'

async function state(tx,context) {
  const member=(await tx.query('SELECT role FROM memberships WHERE actor_id=$1 AND business_id=$2 FOR SHARE',[context.actorId,context.businessId])).rows[0]
  if(member?.role!=='seller') throw new DomainError('forbidden')
  const business=(await tx.query('SELECT data FROM businesses WHERE id=$1 FOR UPDATE',[context.businessId])).rows[0]?.data
  if(!business) throw new DomainError('not_found')
  validate('business',business)
  const saved=(await tx.query('SELECT revision,links,location_visibility FROM business_link_drafts WHERE business_id=$1',[context.businessId])).rows[0]
  return {business,draft:saved??{revision:1,links:business.links,location_visibility:'private'}}
}
function binding(context,current,input) {
  revision(input.expected_revision);revision(input.draft_revision)
  if(current.business.revision!==input.expected_revision||current.draft.revision!==input.draft_revision) throw new DomainError('revision_conflict')
  parseLinkDraft({draft_revision:current.draft.revision,links:current.draft.links,location_visibility:current.draft.location_visibility})
  return {...context,action:'confirm_business_links',expectedRevision:input.expected_revision,draftRevision:input.draft_revision,
    contentDigest:digest({links:current.draft.links,location_visibility:current.draft.location_visibility})}
}
export function businessProfile(pool) {
  return {
    read:context=>transaction(pool,tx=>state(tx,context)),
    async save(context,input) {
      parseLinkDraft(input);revision(input.draft_revision)
      return transaction(pool,async tx=>{
        const current=await state(tx,context)
        if(current.draft.revision!==input.draft_revision) throw new DomainError('revision_conflict')
        const row=(await tx.query(`INSERT INTO business_link_drafts VALUES($1,$2,$3,$4)
          ON CONFLICT(business_id) DO UPDATE SET revision=EXCLUDED.revision,links=EXCLUDED.links,location_visibility=EXCLUDED.location_visibility
          RETURNING revision,links,location_visibility`,[context.businessId,current.draft.revision+1,JSON.stringify(input.links),input.location_visibility])).rows[0]
        return row
      })
    },
    async review(context,input) {
      exact(input,['expected_revision','draft_revision'])
      return transaction(pool,async tx=>{
        const current=await state(tx,context),bound=binding(context,current,input)
        const approval=await catalogueApprovals.issue(tx,bound)
        return {approval_id:approval.approvalId,expires_at:approval.expiresAt,business_id:context.businessId,
          expected_revision:input.expected_revision,draft_revision:input.draft_revision,links:current.draft.links,location_visibility:current.draft.location_visibility}
      })
    },
    async confirm(context,input,key,requestId) {
      exact(input,['approval_id','expected_revision','draft_revision','confirmed'])
      if(input.confirmed!==true) throw new DomainError('confirmation_required')
      uuid(input.approval_id);revision(input.expected_revision);revision(input.draft_revision);uuid(requestId)
      if(typeof key!=='string'||!key.length||key.length>200) throw new DomainError('idempotency_key_required')
      return transaction(pool,async tx=>{
        const current=await state(tx,context)
        const action='confirm_business_links',fingerprint=digest(input)
        await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[JSON.stringify([context.actorId,context.businessId,action,key])])
        const prior=(await tx.query('SELECT fingerprint,result FROM command_results WHERE actor_id=$1 AND business_id=$2 AND action=$3 AND idempotency_key=$4',[context.actorId,context.businessId,action,key])).rows[0]
        if(prior) {if(prior.fingerprint!==fingerprint) throw new DomainError('idempotency_conflict');validate('business',prior.result);return prior.result}
        const bound=binding(context,current,input)
        await catalogueApprovals.consume(tx,input.approval_id,bound)
        const result={...current.business,links:current.draft.links,revision:current.business.revision+1}
        validate('business',result)
        await tx.query('UPDATE businesses SET data=$2 WHERE id=$1',[context.businessId,result])
        await tx.query('INSERT INTO business_profile_audit(id,actor_id,business_id,revision,request_id,before_links,after_links) VALUES($1,$2,$3,$4,$5,$6,$7)',
          [randomUUID(),context.actorId,context.businessId,result.revision,requestId,JSON.stringify(current.business.links),JSON.stringify(result.links)])
        const event={event_id:randomUUID(),event_type:'business.profile_updated.v1',schema_version:1,source:'business-service',occurred_at:new Date().toISOString(),business_id:context.businessId,correlation_id:requestId,data:{revision:result.revision}}
        validate('event',event)
        await tx.query('INSERT INTO catalogue_outbox(event_id,event) VALUES($1,$2)',[event.event_id,event])
        await tx.query('INSERT INTO command_results VALUES($1,$2,$3,$4,$5,$6)',[context.actorId,context.businessId,action,key,fingerprint,result])
        return result
      })
    }
  }
}
