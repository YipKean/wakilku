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
      'siteStructure',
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

test('structure and metadata reveal social destinations without inferring ownership', () => {
  const result = extractDraft(`
    <h1>Example Bakery</h1><h2>Our menu</h2>
    <script type="application/ld+json">{"@type":"Bakery","sameAs":["https://instagram.com/example","https://facebook.com/example"]}</script>
    <link rel="me" href="https://www.tiktok.com/@example">
    <nav><a href="/contact#hours">Hubungi kami</a><a href="/about">Our story</a><a href="/products">Products</a></nav>
    <footer><a aria-label="Instagram" href="https://instagram.com/example"></a></footer>
    <a href="https://other.example/contact">Contact elsewhere</a>
    <a href="#contact">Contact section</a>
  `, 'https://example.com/')
  assert.deepEqual(result.draft.siteStructure.sections.map((x) => x.value), ['Example Bakery', 'Our menu'])
  assert.deepEqual(result.draft.siteStructure.pages.map((x) => [x.value.url, x.value.kind]), [
    ['https://example.com/contact', 'contact'], ['https://example.com/about', 'about'],
    ['https://example.com/products', 'catalogue']
  ])
  assert.equal(result.draft.socialDestinations.length, 3)
  assert.equal(result.draft.socialDestinations[0].method, 'json-ld')
  assert.equal(result.draft.socialDestinations[2].method, 'metadata')
  assert.deepEqual(result.draft.products, [])
})

test('discovery follows only two same-site information pages and preserves provenance', async (t) => {
  const calls = []
  t.mock.method(http, 'get', (url, _opts, callback) => {
    calls.push(url.href)
    const body = url.pathname === '/' ? `
      <h1>Shop</h1><nav><a href="/contact">Contact</a><a href="/about">About</a>
      <a href="/contact/team">Team contact</a><a href="/products">Products</a></nav>`
      : '<footer><a href="https://instagram.com/example">Instagram</a><a href="https://wa.me/60000000000">Order</a><a href="/contact/deeper">Contact more</a></footer>'
    const response = Object.assign(Readable.from([Buffer.from(body)]), {
      statusCode: 200, headers: { 'content-type': 'text/html' }
    })
    process.nextTick(callback, response)
    return new EventEmitter()
  })
  const result = await importUrl('http://example.com/')
  assert.deepEqual(calls, ['http://example.com/', 'http://example.com/contact', 'http://example.com/about'])
  assert.equal(result.draft.socialDestinations.length, 1)
  assert.equal(result.draft.socialDestinations[0].sourceUrl, 'http://example.com/contact')
  assert.equal(result.draft.socialDestinations[0].evidence, 'footer: Instagram')
  assert.ok(!result.draft.missingFields.includes('orderingDestinations'))
})

test('discovery refuses cross-origin redirects while retaining the initial draft', async (t) => {
  const calls = []
  t.mock.method(http, 'get', (url, _opts, callback) => {
    calls.push(url.href)
    const root = url.pathname === '/'
    const response = Object.assign(Readable.from([Buffer.from(root ? '<h1>Shop</h1><a href="/contact">Contact</a>' : '')]), {
      statusCode: root ? 200 : 302,
      headers: root ? { 'content-type': 'text/html' } : { location: 'http://outside.example/contact' }
    })
    process.nextTick(callback, response)
    return new EventEmitter()
  })
  const result = await importUrl('http://example.com/')
  assert.equal(result.status, 'draft')
  assert.equal(result.draft.businessName.value, 'Shop')
  assert.equal(calls.length, 2)
  assert.match(result.draft.warnings[0], /cross_origin_redirect/)
})
