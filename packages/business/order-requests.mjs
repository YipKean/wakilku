import {randomUUID} from 'node:crypto'
import {transaction} from './dist/database.js'
import {DomainError,digest,revision,uuid,validate} from './dist/model.js'
import {exact} from './profile-links.mjs'

function parseContact(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new DomainError('contact_required')
  exact(value,['name','destination'])
  const name=typeof value.name==='string' ? value.name.trim() : ''
  const destination=typeof value.destination==='string' ? value.destination.trim() : ''
  const email=/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(destination)
  const phone=/^\+?[0-9 ()-]+$/.test(destination) && /^\d{7,15}$/.test(destination.replace(/\D/g,''))
  if (!name || name.length>100 || /[\p{Cc}]/u.test(name+destination) ||
      destination.length>254 || !(email||phone)) throw new DomainError('invalid_contact')
  return {name,destination}
}
async function authorize(tx,context,role) {
  const row=(await tx.query('SELECT role FROM memberships WHERE actor_id=$1 AND business_id=$2 FOR SHARE',[context.actorId,context.businessId])).rows[0]
  if(row?.role!==role) throw new DomainError('forbidden')
}
export function orderRequests(pool) {
  return {
    async create(context,businessId,input,key,requestId) {
      uuid(businessId);uuid(requestId);exact(input,Object.hasOwn(input??{},'contact')?['product_id','expected_revision','quantity','confirmed','contact']:['product_id','expected_revision','quantity','confirmed']);uuid(input.product_id);revision(input.expected_revision)
      if(input.confirmed!==true) throw new DomainError('confirmation_required')
      if(!Number.isSafeInteger(input.quantity)||input.quantity<1) throw new DomainError('invalid_quantity')
      if(typeof key!=='string'||key.length<1||key.length>200) throw new DomainError('idempotency_key_required')
      if(context.businessId!==businessId) throw new DomainError('not_found')
      const fingerprint=digest(input)
      return transaction(pool,async tx=>{
        await authorize(tx,context,'buyer')
        await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[JSON.stringify(['order-request',context.actorId,businessId,key])])
        const prior=(await tx.query('SELECT fingerprint,data FROM order_requests WHERE buyer_id=$1 AND business_id=$2 AND idempotency_key=$3',[context.actorId,businessId,key])).rows[0]
        if(prior) {if(prior.fingerprint!==fingerprint)throw new DomainError('idempotency_conflict');return prior.data}
        const contact=parseContact(input.contact)
        // Lock published terms against concurrent withdrawal or price changes until snapshot commit.
        const business=(await tx.query('SELECT data FROM businesses WHERE id=$1 FOR SHARE',[businessId])).rows[0]?.data
        const product=(await tx.query('SELECT data FROM products WHERE id=$1 AND business_id=$2 FOR SHARE',[input.product_id,businessId])).rows[0]?.data
        if(business?.status!=='published'||product?.status!=='published') throw new DomainError('not_found')
        if(product.revision!==input.expected_revision) throw new DomainError('revision_conflict')
        if(product.availability==='out_of_stock') throw new DomainError('product_unavailable')
        const total=product.price_minor*input.quantity
        if(!Number.isSafeInteger(product.price_minor)||product.price_minor<0||!Number.isSafeInteger(total)) throw new DomainError('invalid_total')
        const data={id:randomUUID(),contact,business_id:businessId,product_id:product.id,product_revision:product.revision,status:'requested',quantity:input.quantity,
          unit_price_minor:product.price_minor,total_minor:total,currency:'MYR',product_name:product.name,unit:product.unit,quantity_per_unit:product.quantity_per_unit,created_at:new Date().toISOString()}
        await tx.query('INSERT INTO order_requests(id,business_id,buyer_id,product_id,idempotency_key,fingerprint,data) VALUES($1,$2,$3,$4,$5,$6,$7)',[data.id,businessId,context.actorId,product.id,key,fingerprint,data])
        await tx.query("INSERT INTO order_request_audit(id,order_request_id,business_id,actor_id,action,outcome,request_id) VALUES($1,$2,$3,$4,'request','allow',$5)",[randomUUID(),data.id,businessId,context.actorId,requestId])
        const event={event_id:randomUUID(),event_type:'order.requested.v1',schema_version:1,source:'business-service',occurred_at:data.created_at,business_id:businessId,correlation_id:requestId,data:{order_request_id:data.id,product_id:product.id}}
        validate('event',event)
        await tx.query('INSERT INTO catalogue_outbox(event_id,event) VALUES($1,$2)',[event.event_id,event])
        return data
      })
    },
    async list(context) {
      return transaction(pool,async tx=>{await authorize(tx,context,'seller');return {order_requests:(await tx.query("SELECT data - 'contact' AS data FROM order_requests WHERE business_id=$1 ORDER BY created_at DESC,id",[context.businessId])).rows.map(row=>row.data)}})
    },
    async read(context,id,role='seller') {
      uuid(id)
      return transaction(pool,async tx=>{
        await authorize(tx,context,role)
        const row=(await tx.query('SELECT data FROM order_requests WHERE id=$1 AND business_id=$2 AND ($3::uuid IS NULL OR buyer_id=$3)',[id,context.businessId,role==='buyer'?context.actorId:null])).rows[0]
        if(!row)throw new DomainError('not_found')
        return row.data
      })
    }
  }
}
