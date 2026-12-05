import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { sellerConfirmation } from '../seller-approval/seller-confirmation.mjs'
import { localPool } from './dist/database.js'
import { DomainError, uuid, revision } from './dist/model.js'
import { resolveSession, SessionError } from './local-session.mjs'

class RequestError extends Error {
  constructor(message,status=400) { super(message);this.status=status }
}
function fields(body,keys) {
  if (!body || Array.isArray(body) || typeof body!=='object' || Object.keys(body).length!==keys.length || keys.some(key=>!(key in body))) throw new RequestError('invalid_body')
}
async function json(req) {
  if(req.headers['content-type']?.split(';')[0] !== 'application/json') throw new RequestError('json_required',415)
  let size=0;const chunks=[]
  for await(const chunk of req) {
    size+=chunk.length
    if(size>16384) throw new RequestError('body_too_large',413)
    chunks.push(chunk)
  }
  try {return JSON.parse(Buffer.concat(chunks).toString('utf8'))} catch {throw new RequestError('invalid_json')}
}
function status(error) {
  if(error instanceof RequestError) return error.status
  if(error instanceof SessionError) return error.message==='forbidden'?403:401
  if(error instanceof DomainError) {
    if(error.message==='forbidden') return 403
    if(error.message==='not_found') return 404
    if(['revision_conflict','idempotency_conflict','invalid_or_expired_approval','withdraw_before_publish','not_published'].includes(error.message)) return 409
    return 400
  }
  return 500
}
export function createSellerServer({pool,allowedOrigin='http://127.0.0.1:8790'}) {
  return createServer(async(req,res)=>{
    const requestId=randomUUID()
    const respond=(code,data)=>{
      res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Request-ID':requestId})
      res.end(JSON.stringify(code<400?{success:true,data,meta:{request_id:requestId}}:{success:false,error:{code:data},meta:{request_id:requestId}}))
    }
    try {
      if(req.headers.origin && req.headers.origin!==allowedOrigin || req.headers['sec-fetch-site']==='cross-site') throw new RequestError('origin_denied',403)
      const route=/^\/v1\/products\/([a-f0-9-]+)\/(review|publish|unpublish)$/.exec(req.url??'')
      if(!route) return respond(404,'not_found')
      if(req.method!=='POST') return respond(405,'method_not_allowed')
      const productId=route[1];uuid(productId)
      const context=await resolveSession(pool,req.headers.authorization)
      // The resolver is closed over verified server context, never request-body identity.
      const handlers=sellerConfirmation(pool,async()=>context)
      const body=await json(req)
      if(route[2]==='review') {
        fields(body,['action','expected_revision','draft_revision'])
        if(!['publish','withdraw'].includes(body.action)) throw new RequestError('invalid_action')
        revision(body.expected_revision);revision(body.draft_revision)
        const card=await handlers.prepare({productId,action:body.action,expectedRevision:body.expected_revision,draftRevision:body.draft_revision})
        return respond(200,{approval_id:card.approvalId,expires_at:card.expiresAt,product_id:productId,
          action:card.action,expected_revision:card.expectedRevision,draft_revision:card.draftRevision,fields:card.fields})
      }
      fields(body,['approval_id','expected_revision','draft_revision','confirmed'])
      if(body.confirmed!==true) throw new RequestError('confirmation_required')
      uuid(body.approval_id);revision(body.expected_revision);revision(body.draft_revision)
      const idempotencyKey=req.headers['idempotency-key']
      if(typeof idempotencyKey!=='string'||!idempotencyKey.length||idempotencyKey.length>200) throw new RequestError('idempotency_key_required')
      return respond(200,await handlers.confirm({productId,action:route[2]==='publish'?'publish':'withdraw',
        expectedRevision:body.expected_revision,draftRevision:body.draft_revision,approvalId:body.approval_id,idempotencyKey,requestId}))
    } catch(error) {
      const code=status(error)
      respond(code,code===500?'service_unavailable':error.message)
    }
  })
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const pool=localPool()
  const port=Number(process.env.SELLER_PORT??8790)
  const server=createSellerServer({pool,allowedOrigin:`http://127.0.0.1:${port}`})
  server.listen(port,'127.0.0.1',()=>console.log(`Local fictional seller API: http://127.0.0.1:${port}`))
  const stop=()=>server.close(()=>{void pool.end()})
  process.once('SIGINT',stop);process.once('SIGTERM',stop)
}
