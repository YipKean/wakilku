import { confirmationResponse, draftResponse, publishedCatalogue, sellerProductResponse } from './dto.js'
import type pg from 'pg'
import { randomUUID } from 'node:crypto'
import { transaction } from './database.js'
import { digest, DomainError, edited, parseEditable, revision, uuid, validate } from './model.js'
import type { Action, Context, Editable, Product } from './model.js'

export type ApprovalBinding = Context & {
  action: Action; productId: string; expectedRevision: number; draftRevision: number; contentDigest: string
}
export type Challenge = { approvalId: string; expiresAt: string }
export interface ApprovalPort {
  issue(tx: pg.PoolClient, binding: ApprovalBinding): Promise<Challenge>
  consume(tx: pg.PoolClient, approvalId: string, binding: ApprovalBinding): Promise<void>
}
export type Command = {
  productId: string; action: Action; expectedRevision: number; draftRevision: number;
  approvalId: string; idempotencyKey: string; requestId: string
}
async function authorize(tx: pg.PoolClient, context: Context) {
  uuid(context.actorId); uuid(context.businessId)
  const row = await tx.query('SELECT role FROM memberships WHERE actor_id=$1 AND business_id=$2 FOR SHARE', [context.actorId, context.businessId])
  if (row.rows[0]?.role !== 'seller') throw new DomainError('forbidden')
}
async function product(tx: pg.PoolClient, context: Context, id: string): Promise<Product> {
  uuid(id)
  const rows = await tx.query('SELECT data FROM products WHERE id=$1 AND business_id=$2 FOR UPDATE', [id, context.businessId])
  if (!rows.rows.length) throw new DomainError('not_found')
  return rows.rows[0].data
}
// Uploaded images are scoped to one product. Keep legacy, UUID-only media compatible.
async function checkPhotos(tx: pg.PoolClient, id: string, shop: string, media: Product['media'], draftRevision: number) {
  if (!media.length) return
  const result = await tx.query(`SELECT asset_id, product_id, business_id,
      jpeg IS NOT NULL AND (expires_at IS NULL OR (expires_at > clock_timestamp() AND (was_attached OR draft_revision=$2))) AS usable
    FROM product_photos WHERE asset_id=ANY($1::uuid[]) FOR UPDATE`, [media.map(m => m.asset_id), draftRevision])
  for (const row of result.rows) {
    if (row.product_id !== id || row.business_id !== shop || !row.usable ||
        media.some(m => m.asset_id.toLowerCase() === row.asset_id && (m.asset_id !== row.asset_id || m.type !== 'image'))) throw new DomainError('photo_unavailable')
  }
}
// Retain a removed photo while either the private draft or the public listing still uses it.
async function expireRemovedPhotos(tx: pg.PoolClient, id: string) {
  await tx.query(`UPDATE product_photos f SET expires_at=clock_timestamp() + interval '24 hours'
    FROM products p JOIN product_drafts d ON p.id=d.product_id
    WHERE f.product_id=p.id AND p.id=$1 AND f.expires_at IS NULL
      AND NOT (d.data->'media' @> jsonb_build_array(jsonb_build_object('asset_id',f.asset_id)))
      AND NOT (p.data->>'status'='published' AND p.data->'media' @> jsonb_build_array(jsonb_build_object('asset_id',f.asset_id)))`, [id])
}
async function reviewed(tx: pg.PoolClient, context: Context, id: string, action: Action, expectedRevision: number, draftRevision: number) {
  if (!['publish','withdraw'].includes(action)) throw new DomainError('invalid_action')
  revision(expectedRevision); revision(draftRevision)
  const current = await product(tx, context, id)
  const draft = (await tx.query('SELECT revision,data FROM product_drafts WHERE product_id=$1', [id])).rows[0]
  if (current.revision !== expectedRevision || !draft || draft.revision !== draftRevision) throw new DomainError('revision_conflict')
  if (action === 'publish' && !['draft','pending_review','unpublished'].includes(current.status)) throw new DomainError('withdraw_before_publish')
  if (action === 'withdraw' && current.status !== 'published') throw new DomainError('not_published')
  const fields: Product = action === 'publish' ? draft.data : current
  if (action === 'publish') {
    const shop = await tx.query('SELECT 1 FROM published_businesses WHERE id=$1', [context.businessId])
    if (!shop.rowCount) throw new DomainError('first_shop_release_required')
    await checkPhotos(tx, id, context.businessId, fields.media, draftRevision)
    for (const media of fields.media) {
      const owned = await tx.query('SELECT id FROM owned_assets WHERE id=$1 AND business_id=$2 FOR SHARE', [media.asset_id, context.businessId])
      if (!owned.rows.length) throw new DomainError('asset_not_owned')
    }
  }
  const binding: ApprovalBinding = { ...context, action, productId: id, expectedRevision, draftRevision, contentDigest: digest(fields) }
  return { current, fields, binding }
}

/** Context must come from a trusted auth adapter. Role is reloaded from PostgreSQL. */
export class Catalogue {
  constructor(private pool: pg.Pool, private approvals: ApprovalPort) {}

  async listSellerProducts(context: Context) {
    return transaction(this.pool, async tx => {
      await authorize(tx, context)
      const rows = await tx.query('SELECT data FROM products WHERE business_id=$1 ORDER BY id', [context.businessId])
      const products = rows.rows.map(row => {
        validate('product', row.data)
        if (row.data.business_id !== context.businessId.toLowerCase()) throw new Error('invalid_seller_product_response')
        return row.data as Product
      })
      return { products }
    })
  }

  async createSellerProduct(context: Context, input: Editable, key: string) {
    if (typeof key !== 'string' || !key.length || key.length > 200) throw new DomainError('idempotency_key_required')
    const fields = parseEditable(input)
    const fingerprint = digest(fields)
    const action = 'create_product'
    return transaction(this.pool, async tx => {
      await authorize(tx, context)
      const scope = JSON.stringify([context.actorId, context.businessId, action, key])
      await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [scope])
      const prior = (await tx.query('SELECT fingerprint,result FROM command_results WHERE actor_id=$1 AND business_id=$2 AND action=$3 AND idempotency_key=$4', [context.actorId,context.businessId,action,key])).rows[0]
      if (prior) {
        if (prior.fingerprint !== fingerprint) throw new DomainError('idempotency_conflict')
        return sellerProductResponse(prior.result, prior.result.product.id, context.businessId)
      }
      const now = new Date().toISOString()
      const data: Product = { ...fields, id: randomUUID(), business_id: context.businessId.toLowerCase(), status: 'draft', revision: 1, created_at: now, updated_at: now }
      validate('product', data)
      const result = sellerProductResponse({ product: data, draft: { revision: 1, data } }, data.id, context.businessId)
      await tx.query('INSERT INTO products(id,business_id,data) VALUES($1,$2,$3)', [data.id,context.businessId,data])
      await tx.query('INSERT INTO product_drafts(product_id,revision,data) VALUES($1,1,$2)', [data.id,data])
      await tx.query('INSERT INTO command_results VALUES($1,$2,$3,$4,$5,$6)', [context.actorId,context.businessId,action,key,fingerprint,result])
      return result
    })
  }

  async getSellerProduct(context: Context, productId: string) {
    return transaction(this.pool, async tx => {
      await authorize(tx, context)
      const current = await product(tx, context, productId)
      const draft = (await tx.query('SELECT revision,data FROM product_drafts WHERE product_id=$1', [productId])).rows[0]
      return sellerProductResponse({ product: current, draft }, productId, context.businessId)
    })
  }

  async getDraft(context: Context, productId: string) {
    return transaction(this.pool, async tx => {
      await authorize(tx, context)
      await product(tx, context, productId)
      const row = (await tx.query('SELECT revision,data FROM product_drafts WHERE product_id=$1', [productId])).rows[0]
      return draftResponse(row, productId, context.businessId)
    })
  }

  async stagePhoto(context: Context, productId: string, draftRevision: number, uploadKey: string, sourceHash: string, jpeg: Buffer) {
    uuid(uploadKey); revision(draftRevision)
    return transaction(this.pool, async tx => {
      await authorize(tx, context)
      await product(tx, context, productId)
      const { actorId, businessId } = context
      const scope = JSON.stringify([businessId, actorId, 'photo', uploadKey])
      await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [scope])
      const prior = (await tx.query(`SELECT asset_id,product_id,draft_revision,source_hash,
          jpeg IS NOT NULL AND (expires_at IS NULL OR expires_at > clock_timestamp()) AS usable
        FROM product_photos WHERE business_id=$1 AND actor_id=$2 AND upload_key=$3`, [businessId,actorId,uploadKey])).rows[0]
      if (prior) {
        if (prior.product_id !== productId || prior.source_hash !== sourceHash || prior.draft_revision !== draftRevision)
          throw new DomainError('idempotency_conflict')
        if (!prior.usable) throw new DomainError('photo_unavailable')
        return {asset_id: prior.asset_id, draft_revision: prior.draft_revision}
      }
      const current = (await tx.query('SELECT revision FROM product_drafts WHERE product_id=$1', [productId])).rows[0]
      if (current?.revision !== draftRevision) throw new DomainError('revision_conflict')
      const id = randomUUID()
      await tx.query('INSERT INTO owned_assets(id,business_id) VALUES($1,$2)', [id,businessId])
      await tx.query(`INSERT INTO product_photos(asset_id,product_id,actor_id,business_id,upload_key,source_hash,draft_revision,jpeg)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, [id,productId,actorId,businessId,uploadKey,sourceHash,draftRevision,jpeg])
      return {asset_id: id, draft_revision: draftRevision}
    })
  }

  async draftPhoto(context: Context, productId: string, assetId: string): Promise<Buffer | null> {
    uuid(productId); uuid(assetId)
    return transaction(this.pool, async tx => {
      await authorize(tx, context)
      const result = await tx.query(`SELECT f.jpeg FROM products p JOIN product_drafts d ON d.product_id=p.id
        JOIN owned_assets a ON a.business_id=p.business_id AND a.id=$3
        LEFT JOIN product_photos f ON f.asset_id=a.id
        WHERE p.id=$1 AND p.business_id=$2
          AND d.data->'media' @> jsonb_build_array(jsonb_build_object('asset_id',a.id,'type','image'))
          AND (f.asset_id IS NULL OR (f.product_id=p.id AND f.business_id=p.business_id AND f.jpeg IS NOT NULL
            AND (f.expires_at IS NULL OR f.expires_at > clock_timestamp())))`, [productId,context.businessId,assetId])
      if (!result.rows.length) throw new DomainError('not_found')
      return result.rows[0].jpeg
    })
  }

  async publishedPhoto(shop: string, id: string, asset: string): Promise<Buffer> {
    uuid(shop); uuid(id); uuid(asset)
    const result = await this.pool.query(`SELECT f.jpeg FROM published_catalogue p JOIN product_photos f
      ON f.product_id=p.product_id AND f.business_id=p.business_id
      WHERE p.business_id=$1 AND p.product_id=$2 AND f.asset_id=$3 AND f.jpeg IS NOT NULL
        AND p.product->'media' @> jsonb_build_array(jsonb_build_object('asset_id',$3::uuid,'type','image'))`, [shop,id,asset])
    if (!result.rows.length) throw new DomainError('not_found')
    return result.rows[0].jpeg
  }

  async saveDraft(context: Context, productId: string, expectedDraftRevision: number, input: Editable) {
    revision(expectedDraftRevision)
    return transaction(this.pool, async tx => {
      await authorize(tx, context)
      const current = await product(tx, context, productId)
      const draft = (await tx.query('SELECT revision,data FROM product_drafts WHERE product_id=$1', [productId])).rows[0]
      if (draft.revision !== expectedDraftRevision) throw new DomainError('revision_conflict')
      const data = edited(draft.data, input)
      await checkPhotos(tx, productId, context.businessId, data.media, expectedDraftRevision)
      await tx.query('UPDATE product_photos SET expires_at=NULL,was_attached=true WHERE product_id=$1 AND asset_id=ANY($2::uuid[]) AND expires_at IS NOT NULL',
        [productId,data.media.map(m => m.asset_id)])
      data.status = 'pending_review'
      data.revision = current.revision
      data.updated_at = new Date().toISOString()
      const result = await tx.query('UPDATE product_drafts SET revision=revision+1,data=$2 WHERE product_id=$1 RETURNING revision,data', [productId,data])
      await expireRemovedPhotos(tx, productId)
      return draftResponse(result.rows[0], productId, context.businessId)
    })
  }

  async prepareConfirmation(context: Context, productId: string, action: Action, expectedRevision: number, draftRevision: number) {
    return transaction(this.pool, async tx => {
      await authorize(tx, context)
      const review = await reviewed(tx, context, productId, action, expectedRevision, draftRevision)
      const challenge = await this.approvals.issue(tx, review.binding)
      return { ...challenge, ...review.binding, fields: review.fields }
    })
  }

  async importSnapshot(context: Context, productId: string, expectedDraftRevision: number,
    fields: Pick<Editable, 'name' | 'price_minor' | 'unit'>, source: object) {
    revision(expectedDraftRevision)
    return transaction(this.pool, async tx => {
      await authorize(tx, context)
      const current = await product(tx, context, productId)
      const draft = (await tx.query('SELECT revision,data FROM product_drafts WHERE product_id=$1', [productId])).rows[0]
      if (draft.revision !== expectedDraftRevision) throw new DomainError('revision_conflict')
      const { id, business_id, status, revision: ignoredRevision, created_at, updated_at, ...retained } = draft.data
      const data = edited(draft.data, { ...retained, ...fields })
      data.status = 'pending_review'
      data.revision = current.revision
      data.updated_at = new Date().toISOString()
      const result = await tx.query('UPDATE product_drafts SET revision=revision+1,data=$2 WHERE product_id=$1 RETURNING revision,data', [productId,data])
      await tx.query('INSERT INTO private_import_evidence(product_id,draft_revision,business_id,actor_id,source) VALUES($1,$2,$3,$4,$5)',
        [productId,result.rows[0].revision,context.businessId,context.actorId,{...source,missing_fields:data.availability==='unknown'?['availability']:[]}])
      return draftResponse(result.rows[0],productId,context.businessId)
    })
  }

  async confirm(context: Context, command: Command): Promise<Product> {
    uuid(command.productId); uuid(command.approvalId); uuid(command.requestId)
    if (!['publish','withdraw'].includes(command.action) || typeof command.idempotencyKey !== 'string'
      || !command.idempotencyKey.length || command.idempotencyKey.length > 200) throw new DomainError('invalid_command')
    const { requestId, idempotencyKey, ...payload } = command
    const fingerprint = digest(payload)
    return transaction(this.pool, async tx => {
      await authorize(tx, context)
      // Serialize retries before looking at revisions or consuming a challenge.
      const scope = JSON.stringify([context.actorId,context.businessId,command.action,idempotencyKey])
      await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [scope])
      const prior = await tx.query('SELECT fingerprint,result FROM command_results WHERE actor_id=$1 AND business_id=$2 AND action=$3 AND idempotency_key=$4', [context.actorId,context.businessId,command.action,idempotencyKey])
      if (prior.rows.length) {
        if (prior.rows[0].fingerprint !== fingerprint) throw new DomainError('idempotency_conflict')
        return confirmationResponse(prior.rows[0].result, command.productId, context.businessId, command.action)
      }
      const review = await reviewed(tx, context, command.productId, command.action, command.expectedRevision, command.draftRevision)
      await this.approvals.consume(tx, command.approvalId, review.binding)
      const result: Product = { ...review.fields, revision: review.current.revision + 1,
        status: command.action === 'publish' ? 'published' : 'unpublished', updated_at: new Date().toISOString() }
      confirmationResponse(result, command.productId, context.businessId, command.action)
      await tx.query('UPDATE products SET data=$2 WHERE id=$1', [result.id,result])
      await expireRemovedPhotos(tx, result.id)
      await tx.query('INSERT INTO catalogue_audit(id,actor_id,business_id,product_id,action,outcome,revision,request_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
        [randomUUID(),context.actorId,context.businessId,result.id,command.action,'allow',result.revision,requestId])
      const event = { event_id: randomUUID(), event_type: command.action === 'publish' ? 'product.published.v1' : 'product.unpublished.v1',
        schema_version: 1, source: 'business-service', occurred_at: result.updated_at, business_id: context.businessId,
        correlation_id: requestId, data: { product_id: result.id, revision: result.revision } }
      validate('event', event)
      await tx.query('INSERT INTO catalogue_outbox(event_id,event) VALUES($1,$2)', [event.event_id,event])
      await tx.query('INSERT INTO command_results VALUES($1,$2,$3,$4,$5,$6)', [context.actorId,context.businessId,command.action,idempotencyKey,fingerprint,result])
      return result
    })
  }

  /** Public-only compatible snapshot. Call again for each buyer request. */
  async readPublished(businessId: string) {
    uuid(businessId)
    const result = await this.pool.query(`SELECT
      COALESCE((SELECT jsonb_agg(business) FROM published_businesses WHERE id=$1),'[]'::jsonb) AS businesses,
      COALESCE((SELECT jsonb_agg(product ORDER BY product_id) FROM published_catalogue WHERE business_id=$1),'[]'::jsonb) AS products`, [businessId])
    return publishedCatalogue(result.rows[0], businessId)
  }
}
