import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { sellerConfirmation } from '../seller-approval/seller-confirmation.mjs'
import { catalogueApprovals } from '../seller-approval/approvals.mjs'
import { Catalogue } from './dist/catalogue.js'
import { localPool } from './dist/database.js'
import { DomainError, uuid } from './dist/model.js'
import { parseReviewRequest, parseConfirmationRequest, parseDraftSaveRequest, reviewResponse } from './dist/dto.js'
import { resolveSession, SessionError } from './local-session.mjs'
import { importSample } from './snapshot-import.mjs'
import { readSourceObservation, readSourceDirectory } from './source-observations.mjs'
import { readPhoto } from './product-photo.mjs'
import {businessProfile} from './business-profile.mjs'
import { openSellerInbox } from '../seller-agent/enquiry-inbox.mjs'
import {orderRequests} from './order-requests.mjs'
import {resolveBuyerSession} from './buyer-session.mjs'
import {readPublicDirectory} from './public-directory.mjs'
import {liveSourceImports} from './live-source-import.mjs'
import {sellerOnboarding} from './seller-onboarding.mjs'

class RequestError extends Error {
  constructor(message,status=400) { super(message);this.status=status }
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
    if(['forbidden','import_blocked'].includes(error.message)) return 403
    if(error.message==='import_held') return 422
    if(error.message==='not_found') return 404
    if(error.message==='jpeg_required') return 415
    if(error.message==='photo_too_large') return 413
    if(error.message==='photo_unavailable') return 409
    if(['revision_conflict','idempotency_conflict','invalid_or_expired_approval','withdraw_before_publish','not_published','first_shop_release_required','onboarding_not_claimed','onboarding_already_released','onboarding_import_required','onboarding_unreviewed_publication'].includes(error.message)) return 409
    return 400
  }
  return 500
}
export function createSellerServer({pool,allowedOrigin='http://127.0.0.1:8790',firebaseSessions,sourceReader,enquiryDbPath=process.env.WAKILKU_ENQUIRY_DB}) {
  const catalogue = new Catalogue(pool, catalogueApprovals)
  const profile=businessProfile(pool)
  const orders=orderRequests(pool)
  const onboarding=sellerOnboarding(pool)
  const sourceImports=liveSourceImports(pool,sourceReader?{readUrl:sourceReader}:{})
  let inbox
  const server = createServer(async(req,res)=>{
    const requestId=randomUUID()
    const photoResponse=bytes=>{
      res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':bytes.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Request-ID':requestId})
      return res.end(bytes)
    }
    const respond=(code,data)=>{
      res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Request-ID':requestId})
      res.end(JSON.stringify(code<400?{success:true,data,meta:{request_id:requestId}}:{success:false,error:{code:data},meta:{request_id:requestId}}))
    }
    try {
      if(req.headers.origin && req.headers.origin!==allowedOrigin || req.headers['sec-fetch-site']==='cross-site') throw new RequestError('origin_denied',403)
      const inboxRoute=/^\/v1\/seller\/enquiries(?:\?before=([a-f0-9-]+)|\/([a-f0-9-]+)(\/handle)?)?$/i.exec(req.url??'')
      if(inboxRoute) {
        const [,before,id,handle]=inboxRoute
        if(req.method!==(handle?'POST':'GET')) return respond(405,'method_not_allowed')
        const context=await resolveSession(pool,req.headers.authorization,firebaseSessions)
        if(before || id) uuid(before || id)
        if(handle) {
          const input=await json(req)
          if(!input || typeof input!=='object' || Array.isArray(input) || Object.keys(input).length) throw new RequestError('invalid_body')
        }
        if(!enquiryDbPath) return respond(503,'inbox_unavailable')
        inbox ??= openSellerInbox(enquiryDbPath)
        if(!id) return respond(200,inbox.list(context,before))
        const entry=handle?inbox.markHandled(context,id):inbox.read(context,id)
        return entry ? respond(200,entry) : respond(404,'not_found')
      }
      if(req.url==='/v1/public/businesses') {
        if(req.method!=='GET') return respond(405,'method_not_allowed')
        return respond(200,await readPublicDirectory(pool))
      }
      const sellerOrders=/^\/v1\/seller\/order-requests(?:\/([a-f0-9-]+))?$/.exec(req.url??'')
      if(sellerOrders) {
        if(req.method!=='GET') return respond(405,'method_not_allowed')
        const context=await resolveSession(pool,req.headers.authorization,firebaseSessions)
        return respond(200,sellerOrders[1]?await orders.read(context,sellerOrders[1]):await orders.list(context))
      }
      const buyerOrders=/^\/v1\/buyer\/businesses\/([a-f0-9-]+)\/order-requests$/.exec(req.url??'')
      if(buyerOrders) {
        if(req.method!=='POST') return respond(405,'method_not_allowed')
        const context=await resolveBuyerSession(pool,req.headers.authorization)
        return respond(200,await orders.create(context,buyerOrders[1],await json(req),req.headers['idempotency-key'],requestId))
      }
      const buyerReceipt=/^\/v1\/buyer\/order-requests\/([a-f0-9-]+)$/.exec(req.url??'')
      if(buyerReceipt) {
        if(req.method!=='GET') return respond(405,'method_not_allowed')
        const context=await resolveBuyerSession(pool,req.headers.authorization)
        return respond(200,await orders.read(context,buyerReceipt[1],'buyer'))
      }
      const sourceRoute=/^\/v1\/seller\/source-imports(?:\/([a-f0-9-]+)(\/select)?)?$/.exec(req.url??'')
      if(sourceRoute) {
        const [,id,selection]=sourceRoute
        if(req.method!==(id&&!selection?'GET':'POST')) return respond(405,'method_not_allowed')
        const context=await resolveSession(pool,req.headers.authorization,firebaseSessions)
        if(!id) return respond(200,await sourceImports.create(context,await json(req)))
        if(selection) return respond(200,await sourceImports.select(context,id,await json(req)))
        return respond(200,await sourceImports.read(context,id))
      }
      const onboardingRoute=/^\/v1\/seller\/onboarding\/(claim|review|confirm)$/.exec(req.url??'')
      if(onboardingRoute) {
        const action=onboardingRoute[1]
        if(req.method!=='POST'&&!(action==='claim'&&req.method==='GET')) return respond(405,'method_not_allowed')
        const context=await resolveSession(pool,req.headers.authorization,firebaseSessions)
        if(action==='claim') return respond(200,await onboarding.claim(context,req.method==='POST'?await json(req):undefined,req.method==='POST'))
        const input=await json(req)
        if(action==='review') return respond(200,await onboarding.review(context,input))
        return respond(200,await onboarding.confirm(context,input,req.headers['idempotency-key'],requestId))
      }
      const profileRoute=/^\/v1\/seller\/business\/profile(?:\/(draft|review|confirm))?$/.exec(req.url??'')
      if(profileRoute) {
        const action=profileRoute[1]
        if(req.method!==(action==='draft'?'PUT':action?'POST':'GET')) return respond(405,'method_not_allowed')
        const context=await resolveSession(pool,req.headers.authorization,firebaseSessions)
        if(!action) return respond(200,await profile.read(context))
        const input=await json(req)
        if(action==='draft') return respond(200,await profile.save(context,input))
        if(action==='review') return respond(200,await profile.review(context,input))
        return respond(200,await profile.confirm(context,input,req.headers['idempotency-key'],requestId))
      }
      if(req.url==='/v1/source-observations') {
        if(req.method!=='GET') return respond(405,'method_not_allowed')
        return respond(200,await readSourceDirectory(pool,req.headers.authorization))
      }
      const observationRoute=/^\/v1\/source-observations\/([a-z0-9-]+)$/.exec(req.url??'')
      if(observationRoute) {
        if(req.method!=='GET') return respond(405,'method_not_allowed')
        return respond(200,await readSourceObservation(pool,req.headers.authorization,observationRoute[1]))
      }
      const publicRoute=/^\/v1\/public\/businesses\/([a-f0-9-]+)\/catalogue$/.exec(req.url??'')
      if(publicRoute) {
        if(req.method!=='GET') return respond(405,'method_not_allowed')
        uuid(publicRoute[1])
        return respond(200,await catalogue.readPublished(publicRoute[1]))
      }
      const draftPhoto=/^\/v1\/seller\/products\/([a-f0-9-]+)\/photos\/([a-f0-9-]+)$/.exec(req.url??'')
      if(draftPhoto) {
        if(req.method!=='GET') return respond(405,'method_not_allowed')
        const ctx=await resolveSession(pool,req.headers.authorization,firebaseSessions)
        const bytes=await catalogue.draftPhoto(ctx,draftPhoto[1],draftPhoto[2])
        if(bytes===null) {
          res.writeHead(204,{'Cache-Control':'no-store','X-Request-ID':requestId})
          return res.end()
        }
        return photoResponse(bytes)
      }
      const photoRoute=/^\/v1\/seller\/products\/([a-f0-9-]+)\/photos$/.exec(req.url??'')
      if(photoRoute) {
        if(req.method!=='POST') return respond(405,'method_not_allowed')
        const id=photoRoute[1],key=req.headers['idempotency-key'],revision=req.headers['x-draft-revision']
        uuid(id);uuid(key)
        if(!/^[1-9]\d{0,9}$/.test(revision??'')) throw new RequestError('invalid_revision')
        const ctx=await resolveSession(pool,req.headers.authorization,firebaseSessions)
        await catalogue.getDraft(ctx,id)
        const {jpeg,sourceHash}=await readPhoto(req)
        return respond(200,await catalogue.stagePhoto(ctx,id,Number(revision),key,sourceHash,jpeg))
      }
      const publishedPhoto=/^\/v1\/public\/businesses\/([a-f0-9-]+)\/products\/([a-f0-9-]+)\/photos\/([a-f0-9-]+)$/.exec(req.url??'')
      if(publishedPhoto) {
        if(req.method!=='GET') return respond(405,'method_not_allowed')
        const bytes=await catalogue.publishedPhoto(...publishedPhoto.slice(1))
        return photoResponse(bytes)
      }
      if(req.url==='/v1/seller/products') {
        if(!['GET','POST'].includes(req.method)) return respond(405,'method_not_allowed')
        const context=await resolveSession(pool,req.headers.authorization,firebaseSessions)
        if(req.method==='GET') return respond(200,await catalogue.listSellerProducts(context))
        return respond(200,await catalogue.createSellerProduct(context,await json(req),req.headers['idempotency-key']))
      }
      const importRoute=/^\/v1\/seller\/products\/([a-f0-9-]+)\/import$/.exec(req.url??'')
      if(importRoute) {
        if(req.method!=='POST') return respond(405,'method_not_allowed')
        uuid(importRoute[1])
        const context=await resolveSession(pool,req.headers.authorization,firebaseSessions)
        return respond(200,await importSample(catalogue,context,importRoute[1],await json(req)))
      }
      const sellerRoute=/^\/v1\/seller\/products\/([a-f0-9-]+)(\/draft)?$/.exec(req.url??'')
      if(sellerRoute) {
        if(req.method!==(sellerRoute[2]?'PUT':'GET')) return respond(405,'method_not_allowed')
        const productId=sellerRoute[1];uuid(productId)
        const context=await resolveSession(pool,req.headers.authorization,firebaseSessions)
        if(!sellerRoute[2]) return respond(200,await catalogue.getSellerProduct(context,productId))
        const body=parseDraftSaveRequest(await json(req))
        return respond(200,await catalogue.saveDraft(context,productId,body.draft_revision,body.fields))
      }
      const route=/^\/v1\/products\/([a-f0-9-]+)\/(review|publish|unpublish)$/.exec(req.url??'')
      if(!route) return respond(404,'not_found')
      if(req.method!=='POST') return respond(405,'method_not_allowed')
      const productId=route[1];uuid(productId)
      const context=await resolveSession(pool,req.headers.authorization,firebaseSessions)
      // The resolver is closed over verified server context, never request-body identity.
      const handlers=sellerConfirmation(pool,async()=>context)
      const input=await json(req)
      if(route[2]==='review') {
        const body=parseReviewRequest(input)
        const card=await handlers.prepare({productId,action:body.action,expectedRevision:body.expected_revision,draftRevision:body.draft_revision})
        return respond(200,reviewResponse({approval_id:card.approvalId,expires_at:card.expiresAt,product_id:productId,
          action:card.action,expected_revision:card.expectedRevision,draft_revision:card.draftRevision,fields:card.fields},context.businessId))
      }
      const body=parseConfirmationRequest(input)
      const idempotencyKey=req.headers['idempotency-key']
      if(typeof idempotencyKey!=='string'||!idempotencyKey.length||idempotencyKey.length>200) throw new RequestError('idempotency_key_required')
      return respond(200,await handlers.confirm({productId,action:route[2]==='publish'?'publish':'withdraw',
        expectedRevision:body.expected_revision,draftRevision:body.draft_revision,approvalId:body.approval_id,idempotencyKey,requestId}))
    } catch(error) {
      const code=status(error)
      respond(code,code===500?'service_unavailable':error.message)
    }
  })
  // Expired private uploads become unusable immediately. Keep only their replay keys after cleanup.
  const prune = () => pool.query('UPDATE product_photos SET jpeg=NULL WHERE jpeg IS NOT NULL AND expires_at <= clock_timestamp()')
    .catch(() => console.error('Expired catalogue photo cleanup failed'))
  let timer
  server.once('listening', () => { void prune(); timer = setInterval(prune, 60 * 60_000); timer.unref() })
  server.once('close', () => { clearInterval(timer); inbox?.close() })
  return server
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const pool=localPool()
  const port=Number(process.env.SELLER_PORT??8790)
  const server=createSellerServer({pool,allowedOrigin:`http://127.0.0.1:${port}`})
  server.listen(port,'127.0.0.1',()=>console.log(`Local fictional seller API: http://127.0.0.1:${port}`))
  const stop=()=>server.close(()=>{void pool.end()})
  process.once('SIGINT',stop);process.once('SIGTERM',stop)
}
