import { DomainError, parseEditable, revision, schemaValidator, uuid } from './model.js'
import type { Action, Editable, Product } from './model.js'

type Revisions = { expected_revision: number; draft_revision: number }
export type ReviewRequest = Revisions & { action: Action }
export type ConfirmationRequest = Revisions & { approval_id: string; confirmed: true }
export type ReviewResponse = ReviewRequest & {
  approval_id: string; expires_at: string; product_id: string; fields: Product
}
export type ConfirmationResponse = Product
export type DraftResponse = { revision: number; data: Product }
export type SellerProductResponse = { product: Product; draft: DraftResponse }
export type DraftSaveRequest = { draft_revision: number; fields: Editable }
export type PublishedBusiness = {
  id: string; slug: string; name: string; description: string; locale: string
  status: 'published'; service_area?: string; revision: number
  links: { label: string; kind: 'social' | 'website' | 'marketplace' | 'contact' | 'custom'; url: string }[]
}
export type PublishedCatalogue = {
  businesses: PublishedBusiness[]
  products: (Product & { status: 'published' })[]
}

function exactFields(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))) {
    throw new DomainError('invalid_body')
  }
}
function revisions(body: Record<string, unknown>): Revisions {
  revision(body.expected_revision)
  revision(body.draft_revision)
  return { expected_revision: body.expected_revision, draft_revision: body.draft_revision }
}
export function parseReviewRequest(body: unknown): ReviewRequest {
  exactFields(body, ['action', 'expected_revision', 'draft_revision'])
  if (body.action !== 'publish' && body.action !== 'withdraw') throw new DomainError('invalid_action')
  return { action: body.action, ...revisions(body) }
}
export function parseConfirmationRequest(body: unknown): ConfirmationRequest {
  exactFields(body, ['approval_id', 'expected_revision', 'draft_revision', 'confirmed'])
  if (body.confirmed !== true) throw new DomainError('confirmation_required')
  uuid(body.approval_id)
  return { approval_id: body.approval_id, confirmed: true, ...revisions(body) }
}
export function parseDraftSaveRequest(body: unknown): DraftSaveRequest {
  exactFields(body, ['draft_revision', 'fields'])
  revision(body.draft_revision)
  return { draft_revision: body.draft_revision, fields: parseEditable(body.fields) }
}

const product = { $ref: 'https://agamennon.example/schemas/product.schema.json' }
const business = { $ref: 'https://agamennon.example/schemas/business.schema.json' }
const positiveInteger = { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER }
const identifier = { type: 'string', format: 'uuid' }
function record(properties: Record<string, object>) {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false }
}
const checkedProduct = { ...product, properties: {
  price_minor: { maximum: Number.MAX_SAFE_INTEGER }, quantity_per_unit: positiveInteger, revision: positiveInteger
} }
const isDraft = schemaValidator<DraftResponse>(record({ revision: positiveInteger, data: checkedProduct }))
const isReview = schemaValidator<ReviewResponse>(record({
  approval_id: identifier, expires_at: { type: 'string', format: 'date-time' }, product_id: identifier,
  action: { enum: ['publish', 'withdraw'] }, expected_revision: positiveInteger, draft_revision: positiveInteger,
  fields: checkedProduct
}))
const isProduct = schemaValidator<Product>(checkedProduct)
const isSellerProduct = schemaValidator<SellerProductResponse>(record({
  product: checkedProduct, draft: record({ revision: positiveInteger, data: checkedProduct })
}))
const isCatalogue = schemaValidator<PublishedCatalogue>(record({
  businesses: { type: 'array', maxItems: 1, items: { ...business, properties: { status: { const: 'published' } } } },
  products: { type: 'array', items: { allOf: [checkedProduct, { properties: { status: { const: 'published' } } }] } }
}))

// Invalid stored or adapter output is a server fault. Never echo it in an HTTP error.
export function draftResponse(value: unknown, productId: string, businessId: string): DraftResponse {
  if (!isDraft(value) || value.data.id !== productId.toLowerCase() || value.data.business_id !== businessId.toLowerCase()) throw new Error('invalid_draft_response')
  return value
}
export function sellerProductResponse(value: unknown, productId: string, businessId: string): SellerProductResponse {
  if (!isSellerProduct(value) || value.product.id !== productId.toLowerCase() || value.product.business_id !== businessId.toLowerCase()) throw new Error('invalid_seller_product_response')
  draftResponse(value.draft, productId, businessId)
  return value
}
export function reviewResponse(value: unknown, businessId: string): ReviewResponse {
  if (!isReview(value) || value.fields.id !== value.product_id.toLowerCase() || value.fields.business_id !== businessId.toLowerCase()) throw new Error('invalid_review_response')
  return value
}
export function confirmationResponse(value: unknown, productId: string, businessId: string, action: Action): ConfirmationResponse {
  if (!isProduct(value) || value.id !== productId.toLowerCase() || value.business_id !== businessId.toLowerCase() ||
      value.status !== (action === 'publish' ? 'published' : 'unpublished')) throw new Error('invalid_confirmation_response')
  return value
}
export function publishedCatalogue(value: unknown, businessId: string): PublishedCatalogue {
  if (!isCatalogue(value) || value.businesses.some(shop => shop.id !== businessId.toLowerCase()) ||
      value.products.some(item => item.business_id !== value.businesses[0]?.id)) throw new Error('invalid_public_catalogue')
  return value
}
