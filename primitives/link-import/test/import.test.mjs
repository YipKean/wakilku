import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import http from 'node:http'
import dns from 'node:dns'
import { Readable } from 'node:stream'
import { EventEmitter } from 'node:events'
import { extractDraft } from '../dist/extract.js'
import { importUrl } from '../dist/fetch.js'

const source = 'https://example.com/shop/'
const fixture = readFileSync(new URL('./shop.html', import.meta.url), 'utf8')
const structured = (body) =>
  extractDraft(
    '<script type="application/ld+json">' + body + '</script>',
    source
  )

test('offline CLI emits the sourced review draft', () => {
  const run = spawnSync(process.execPath, [
    'dist/cli.js',
    '--html',
    'test/shop.html',
    '--source',
    source
  ])
  assert.equal(run.status, 0)
  const result = JSON.parse(run.stdout)
  assert.deepEqual(result, extractDraft(fixture, source))
  assert.equal(result.status, 'draft')
  const {
    businessName,
    products,
    orderingDestinations,
    warnings,
    missingFields
  } = result.draft
  assert.equal(businessName.value, 'Example Bakery')
  assert.equal(products.length, 2)
  assert.deepEqual(products[0].priceSen, {
    value: 1230,
    sourceUrl: source,
    method: 'json-ld',
    evidence: 'price: MYR 12.30'
  })
  assert.equal(products[0].image.value, source + 'photos/seed.jpg')
  assert.deepEqual(missingFields, [
    'products[0].unit',
    'products[0].availability',
    'products[1].priceSen',
    'products[1].unit',
    'products[1].availability'
  ])
  assert.ok(warnings.includes('Multiple or unsupported offers require review'))
  assert.deepEqual(
    orderingDestinations.map((x) => x.value),
    ['https://wa.me/60000000000', 'https://shopee.com.my/example']
  )
  assert.equal(orderingDestinations[0].evidence, 'Order here')
})

test('amounts need exact sen and explicit currency', () => {
  for (const [currency, price, expected] of [
    ['USD', '1'],
    ['MYR', '0.0100000000000000001'],
    ['MYR', '1e1'],
    ['MYR', '"12–15"'],
    ['MYR', '-1'],
    ['MYR', '90071992547409.92'],
    ['MYR', '0', 0],
    ['MYR', '"17.4"', 1740]
  ]) {
    const result = structured(
      `{"@type":"Product","name":"Bag","offers":{"@type":"Offer","priceCurrency":"${currency}","price":${price}}}`
    )
    assert.equal(result.draft.products[0].priceSen?.value, expected)
  }
})

test('explicit price basis and availability survive as evidence', () => {
  const result = structured(
    JSON.stringify({
      '@type': 'Product',
      name: 'Buns',
      offers: {
        '@type': 'Offer',
        availability: 'https://schema.org/InStock',
        priceSpecification: {
          '@type': 'UnitPriceSpecification',
          price: '5',
          priceCurrency: 'MYR',
          referenceQuantity: { value: 1, unitText: 'box' }
        }
      }
    })
  )
  const product = result.draft.products[0]
  assert.equal(product.unit.value, 'box')
  assert.equal(product.availability.value, 'https://schema.org/InStock')
})

test('metadata and untrusted instructions cannot establish products or authority', () => {
  const { draft } = extractDraft(
    '<h1>Shop<script>bad()</script></h1><h2>Pie RM15</h2><img src="pie"><script type="application/ld+json">{</script><script type="application/ld+json">{"published":true,"owner":"seller"}</script>',
    source
  )
  assert.equal(draft.businessName.value, 'Shop')
  assert.deepEqual(draft.products, [])
  assert.deepEqual(
    Object.keys(draft).sort(),
    [
      'sourceUrl',
      'businessName',
      'products',
      'orderingDestinations',
      'socialDestinations',
      'missingFields',
      'warnings'
    ].sort()
  )
  assert.ok(draft.warnings.includes('Malformed JSON-LD skipped'))
  assert.equal(extractDraft('<p>RM 12</p>', source).reason, 'no_candidates')
})

test('hosted sources retain the link without fetching', async () => {
  for (const host of [
    'linktr.ee',
    'www.instagram.com',
    'm.facebook.com',
    'www.tiktok.com',
    'wa.me',
    'shopee.com.my'
  ]) {
    const url = 'https://' + host + '/example'
    const result = await importUrl(url)
    assert.deepEqual(result, extractDraft(fixture, url))
    assert.equal(result.reason, 'link_only')
    assert.equal(result.draft.sourceUrl, url)
    assert.equal(
      result.draft.orderingDestinations.length,
      ['wa.me', 'shopee.com.my'].includes(host) ? 1 : 0
    )
    assert.equal(
      result.draft.socialDestinations.length,
      ['www.instagram.com', 'm.facebook.com', 'www.tiktok.com'].includes(host) ? 1 : 0
    )
  }
})

test('social destinations retain evidence without becoming ordering or authority', () => {
  const { draft } = extractDraft(`
    <a href="//instagram.com/example">Instagram</a>
    <a href="https://instagram.com/example">Duplicate</a>
    <a href="https://m.facebook.com/example">Facebook</a>
    <a href="https://www.tiktok.com/@example">TikTok</a>
    <a href="https://instagram.com.evil.example/profile">Lookalike</a>
    <a href="https://user:secret@facebook.com/example">Credentials</a>
    <a href="javascript:alert(1)">Unsafe</a>
  `, source)
  assert.deepEqual(draft.socialDestinations.map((x) => x.value), [
    'https://instagram.com/example',
    'https://m.facebook.com/example',
    'https://www.tiktok.com/@example'
  ])
  assert.equal(draft.socialDestinations[0].sourceUrl, source)
  assert.equal(draft.socialDestinations[0].evidence, 'Instagram')
  assert.deepEqual(draft.orderingDestinations, [])
  assert.ok(draft.missingFields.includes('orderingDestinations'))
  assert.deepEqual(draft.products, [])
})

test('invalid targets and private DNS answers fail before connection', async (t) => {
  for (const url of [
    'file:///tmp/a',
    'http://localhost',
    'http://abc.local',
    'http://user:pass@example.com',
    'http://127.1',
    'http://169.254.4.1',
    'http://10.0.0.1',
    'http://[::1]'
  ]) {
    assert.deepEqual(await importUrl(url), {
      status: 'failed',
      reason: 'unsafe_url'
    })
  }
  t.mock.method(dns, 'lookup', (_host, _opts, done) =>
    process.nextTick(done, null, [{ address: '10.2.3.4', family: 4 }])
  )
  assert.equal((await importUrl(source)).reason, 'unsafe_url')
})

test('response limits and redirect policy apply at the fetch entry point', async (t) => {
  let status = 302
  let headers = { location: 'http://192.168.1.1/menu' }
  let body = ''
  const stub = t.mock.method(http, 'get', (_url, _opts, callback) => {
    const response = Object.assign(Readable.from([Buffer.from(body)]), {
      statusCode: status,
      headers
    })
    process.nextTick(callback, response)
    return new EventEmitter()
  })
  const run = () => importUrl('http://example.com')
  assert.equal((await run()).reason, 'unsafe_url')
  assert.equal(stub.mock.callCount(), 1)
  headers.location = '/again'
  assert.equal((await run()).reason, 'redirect_limit')
  status = 200
  headers = { 'content-type': 'image/jpeg' }
  assert.equal((await run()).reason, 'non_html')
  headers['content-type'] = 'text/html'
  body = 'a'.repeat(1048577)
  assert.equal((await run()).reason, 'body_limit')
})

test('a deadline during connection becomes a timeout result', async (t) => {
  const controller = new AbortController()
  t.mock.method(AbortSignal, 'timeout', () => controller.signal)
  t.mock.method(http, 'get', (_url, { signal }) => {
    const req = new EventEmitter()
    signal.addEventListener('abort', () =>
      req.emit('error', new Error('aborted'))
    )
    process.nextTick(() => controller.abort())
    return req
  })
  assert.deepEqual(await importUrl('http://example.com'), {
    status: 'failed',
    reason: 'timeout'
  })
})
