import { confirmationResponse, draftResponse, publishedCatalogue, sellerProductResponse } from './dto.js'
import type pg from 'pg'
import { randomUUID } from 'node:crypto'
import { transaction } from './database.js'
import { digest, DomainError, edited, revision, uuid, validate } from './model.js'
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

  async saveDraft(context: Context, productId: string, expectedDraftRevision: number, input: Editable) {
    revision(expectedDraftRevision)
    return transaction(this.pool, async tx => {
      await authorize(tx, context)
      const current = await product(tx, context, productId)
      const draft = (await tx.query('SELECT revision,data FROM product_drafts WHERE product_id=$1', [productId])).rows[0]
      if (draft.revision !== expectedDraftRevision) throw new DomainError('revision_conflict')
      const data = edited(draft.data, input)
      data.status = 'pending_review'
      data.revision = current.revision
      data.updated_at = new Date().toISOString()
      const result = await tx.query('UPDATE product_drafts SET revision=revision+1,data=$2 WHERE product_id=$1 RETURNING revision,data', [productId,data])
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
        [productId,result.rows[0].revision,context.businessId,context.actorId,source])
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
