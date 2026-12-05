import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseReviewRequest, parseConfirmationRequest, reviewResponse, publishedCatalogue } from '../dist/dto.js'

const fixture = name => JSON.parse(readFileSync(new URL('../../../agamennon-codex/contracts/fixtures/'+name+'.json', import.meta.url)))
const product = fixture('product'), shop = fixture('business')
const review = { action: 'publish', expected_revision: 1, draft_revision: 1 }
const confirm = { approval_id: product.id, expected_revision: 1, draft_revision: 1, confirmed: true }

test('seller DTOs require exact JSON fields and scalar types', () => {
  assert.deepEqual(parseReviewRequest(review), review)
  assert.deepEqual(parseConfirmationRequest(confirm), confirm)
  for (const value of [null, [], {...review, role:'seller'}, {...review, draft_revision:'1'}, {...review, action:'approve'}])
    assert.throws(() => parseReviewRequest(value))
  for (const value of [{...confirm, confirmed:'true'}, {...confirm, approval_id:[product.id]}, {...confirm, business_id:shop.id}])
    assert.throws(() => parseConfirmationRequest(value))
})

test('outbound DTOs reject private fields, malformed nested values and off-scope rows', () => {
  const card = {...review, fields:product, product_id:product.id, expires_at:product.created_at, approval_id:product.id}
  assert.deepEqual(reviewResponse(card, shop.id), card)
  for (const value of [{...card, actorId:shop.id}, {...card, expires_at:'tomorrow'}, {...card, fields:{...product, floor:100}}])
    assert.throws(() => reviewResponse(value, shop.id))
  const snapshot = {businesses:[shop], products:[product]}
  assert.deepEqual(publishedCatalogue(snapshot, shop.id), snapshot)
  for (const value of [{...snapshot, businesses:[]}, {...snapshot, businesses:[{...shop, private_phone:'x'}]},
    {...snapshot, products:[{...product, status:'draft'}]}, {...snapshot, products:[{...product, media:[{private_key:'x'}]}]}])
    assert.throws(() => publishedCatalogue(value, shop.id))
})
