import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as dto from '../../../packages/business/dist/dto.js'

// These inputs belong to the v1 consumer, independently of the current schema fixtures.
const load = name => JSON.parse(readFileSync(new URL(name + '.json', import.meta.url)))
const product = load('product'), shop = load('business')
const approval = '00000000-0000-4000-8000-000000000099'
const versions = { expected_revision: 1, draft_revision: 2 }
test('v1 seller can read, save, review, confirm and withdraw a product', () => {
  const edited = { ...product, price_minor: 3000 }
  const draft = { revision: 2, data: edited }
  const seller = { product, draft }
  assert.deepEqual(dto.sellerProductResponse(seller, product.id, shop.id), seller)
  const {id, business_id, status, revision, created_at, updated_at, ...fields} = edited
  const save = {draft_revision: 2, fields}
  assert.deepEqual(dto.parseDraftSaveRequest(save), save)
  for (const action of ['publish', 'withdraw']) {
    const review = {action, ...versions}
    assert.deepEqual(dto.parseReviewRequest(review), review)
    const card = {...review, product_id: product.id, approval_id: approval, expires_at: '2026-12-05T04:00:00Z', fields: edited}
    assert.deepEqual(dto.reviewResponse(card, shop.id), card)
    const confirm = {...versions, confirmed: true, approval_id: approval}
    assert.deepEqual(dto.parseConfirmationRequest(confirm), confirm)
    const result = {...edited, status: action === 'publish' ? 'published' : 'unpublished'}
    assert.deepEqual(dto.confirmationResponse(result, product.id, shop.id, action), result)
  }
})
test('v1 buyer reads only current published rows in its shop', () => {
  const publicView = { businesses: [shop], products: [product] }
  assert.deepEqual(dto.publishedCatalogue(publicView, shop.id), publicView)
  assert.equal(product.price_minor, 2800)
  assert.equal(product.quantity_per_unit, 10)
  for (const change of [{status:'draft'}, {price_minor:'2800'}, {business_id:approval}, {floor_sen:2000}]) {
    assert.throws(() => dto.publishedCatalogue({...publicView,products:[{...product,...change}]},shop.id))
  }
})
