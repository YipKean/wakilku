import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { once } from 'node:events'
import http from 'node:http'
import dns from 'node:dns'
import { Readable } from 'node:stream'
import { EventEmitter } from 'node:events'
import { extractDraft } from '../dist/extract.js'
import { importUrl } from '../dist/fetch.js'

const source = 'https://example.com/shop/'
const fixture = readFileSync(new URL('./shop.html', import.meta.url), 'utf8')
const allow = async () => 'continue_untrusted'
const clearedDraft = (html, url) => extractDraft(html, url, allow)
const structured = (body) =>
  clearedDraft(
    '<script type="application/ld+json">' + body + '</script>',
    source
  )

test('CLI checks each item through the local Decision API before returning a draft', async t => {
  const token = 'e'.repeat(32)
  const items = []
  let route = 'continue_untrusted'
  const server = http.createServer(async (req, res) => {
    assert.equal(req.url, '/v1/decisions')
    assert.equal(req.headers.authorization, 'Bearer ' + token)
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const request = JSON.parse(Buffer.concat(chunks))
    assert.deepEqual(Object.keys(request), ['text'])
    items.push(JSON.parse(request.text))
    res.end(JSON.stringify({ success: true, data: { policy_version: 'wakilku-screen-v2', route,
      reason_code: route === 'block' ? 'risk_high' : 'below_threshold' } }))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const env = { ...process.env, WAKILKU_DECISION_EXTERNAL_TOKEN: token, WAKILKU_DECISION_PORT: String(server.address().port) }
  const run = () => promisify(execFile)(process.execPath, ['dist/cli.js', '--html', 'test/shop.html', '--source', source], { env })
  const result = JSON.parse((await run()).stdout)
  assert.deepEqual(items.map(item => item.name ?? 'page'), ['page', 'Seed loaf', 'Rolls'])
  assert.deepEqual(result, await clearedDraft(fixture, source))
  route = 'block'
  await assert.rejects(run(), error => {
    assert.deepEqual(JSON.parse(error.stdout), { status: 'failed', reason: 'import_blocked' })
    return error.code === 1
  })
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

test('amounts need exact sen and explicit currency', async () => {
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
    const result = await structured(
      `{"@type":"Product","name":"Bag","offers":{"@type":"Offer","priceCurrency":"${currency}","price":${price}}}`
    )
    assert.equal(result.draft.products[0].priceSen?.value, expected)
  }
})

test('explicit price basis and availability survive as evidence', async () => {
  const result = await structured(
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

test('metadata and untrusted instructions cannot establish products or authority', async () => {
  const { draft } = await clearedDraft(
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
      'mapDestinations',
      'siteStructure',
      'missingFields',
      'warnings'
    ].sort()
  )
  assert.ok(draft.warnings.includes('Malformed JSON-LD skipped'))
  assert.equal((await clearedDraft('<p>RM 12</p>', source)).reason, 'no_candidates')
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
    const result = await importUrl(url, allow)
    assert.deepEqual(result, await clearedDraft(fixture, url))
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

test('social destinations retain evidence without becoming ordering or authority', async () => {
  const { draft } = await clearedDraft(`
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

test('structure and metadata reveal social destinations without inferring ownership', async () => {
  const result = await clearedDraft(`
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
  const result = await importUrl('http://example.com/', allow)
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
  const result = await importUrl('http://example.com/', allow)
  assert.equal(result.status, 'draft')
  assert.equal(result.draft.businessName.value, 'Shop')
  assert.equal(calls.length, 2)
  assert.match(result.draft.warnings[0], /cross_origin_redirect/)
})

test('a stopped item leaves no partial draft, including when an earlier product cleared', async () => {
  for (const [route, reason] of [['hold', 'import_held'], ['block', 'import_blocked'], ['unexpected', 'import_held']]) {
    const seen = []
    const result = await extractDraft(fixture, source, async text => {
      const item = JSON.parse(text)
      seen.push(item.name ?? 'page')
      return item.name === 'Rolls' ? route : 'continue_untrusted'
    })
    assert.deepEqual(seen, ['page', 'Seed loaf', 'Rolls'])
    assert.deepEqual(result, { status: 'failed', reason })
  }
  let calls = 0
  assert.deepEqual(await extractDraft(fixture, source, async () => {
    calls++
    throw Error('unavailable')
  }), { status: 'failed', reason: 'import_held' })
  assert.equal(calls, 1)
})

test('imports send only public fields and hold oversized items without truncating', async () => {
  const product = { '@type': 'Product', name: 'Buns', description: 'Fresh', internal_notes: 'PRIVATE-NOTE' }
  const html = () => `<form><input value="PRIVATE-FORM"></form>
    <script type="application/ld+json">${JSON.stringify(product)}</script>`
  const evidence = []
  const screen = async text => { evidence.push(text); return 'continue_untrusted' }
  const result = await extractDraft(html(), source, screen)
  assert.equal(result.draft.products[0].name.value, 'Buns')
  assert.doesNotMatch(evidence.join(''), /PRIVATE-/)
  product.description = 'a'.repeat(8100)
  evidence.length = 0
  assert.deepEqual(await extractDraft(html(), source, screen), { status: 'failed', reason: 'import_held' })
  assert.equal(evidence.length, 0)
})

test('screened follow-up failure cannot contribute its destinations to a cleared page', async t => {
  t.mock.method(http, 'get', (url, _opts, callback) => {
    const body = url.pathname === '/' ? '<h1>Shop</h1><a href="/contact">Contact</a>'
      : '<a href="https://instagram.com/stopped">Stopped source</a>'
    process.nextTick(callback, Object.assign(Readable.from([Buffer.from(body)]), {
      statusCode: 200, headers: { 'content-type': 'text/html' }
    }))
    return new EventEmitter()
  })
  const result = await importUrl('http://example.com/', async text =>
    text.includes('Stopped source') ? 'block' : 'continue_untrusted')
  assert.equal(result.status, 'draft')
  assert.deepEqual(result.draft.socialDestinations, [])
  assert.match(result.draft.warnings[0], /import_blocked/)
  assert.doesNotMatch(JSON.stringify(result), /instagram|Stopped source/)
})

test('the default importer holds on a missing token, API failure or unsupported decision', async t => {
  const previous = process.env.WAKILKU_DECISION_EXTERNAL_TOKEN
  t.after(() => {
    if (previous === undefined) delete process.env.WAKILKU_DECISION_EXTERNAL_TOKEN
    else process.env.WAKILKU_DECISION_EXTERNAL_TOKEN = previous
  })
  let reply
  const send = t.mock.method(globalThis, 'fetch', async () => reply())
  const held = { status: 'failed', reason: 'import_held' }
  delete process.env.WAKILKU_DECISION_EXTERNAL_TOKEN
  assert.deepEqual(await extractDraft(fixture, source), held)
  assert.equal(send.mock.callCount(), 0)
  process.env.WAKILKU_DECISION_EXTERNAL_TOKEN = 'e'.repeat(32)
  const good = { route: 'continue_untrusted', reason_code: 'below_threshold', policy_version: 'wakilku-screen-v2' }
  for (reply of [
    () => { throw Error('unavailable') },
    () => new Response('{}', { status: 429 }),
    () => new Response('{'),
    () => Response.json({ success: false, data: good }),
    () => Response.json({ success: true, data: { ...good, policy_version: 'unknown' } }),
    () => Response.json({ success: true, data: { ...good, reason_code: 'unavailable' } })
  ]) assert.deepEqual(await extractDraft(fixture, source), held)
})

test('private map/address evidence recognizes exact providers without inventing coordinates',async()=>{
 const result=await clearedDraft(`<script type="application/ld+json">{"@type":"Store","name":"Shop","address":{"streetAddress":"Source street"},"hasMap":"https://maps.google.com/maps?q=shop"}</script><a href="https://maps.google.com.evil.example/maps">Map</a><a href="javascript:alert(1)">Map</a>`,source)
 assert.equal(result.draft.mapDestinations.length,1)
 assert.equal(result.draft.address.value,'Source street')
 assert.equal(result.draft.mapDestinations[0].method,'json-ld')
 assert.equal(result.draft.latitude,undefined)
})

test('opt-in product discovery is bounded and skips cart/query URLs',async t=>{
 const calls=[]
 t.mock.method(http,'get',(url,_opts,callback)=>{
  calls.push(url.href)
  const body=url.pathname==='/'?'<h1>Shop</h1><a href="/products/tea?add-to-cart=1">Product</a><a href="/products/tea">Tea</a><a href="https://other.example/products/other">Other</a>':
   '<script type="application/ld+json">{"@type":"Product","name":"Tea","offers":{"@type":"Offer","price":"15.50","priceCurrency":"MYR"}}</script>'
  process.nextTick(callback,Object.assign(Readable.from([Buffer.from(body)]),{statusCode:200,headers:{'content-type':'text/html'}}))
  return new EventEmitter()
 })
 const result=await importUrl('http://example.com/',allow,{discoverProducts:true})
 assert.deepEqual(calls,['http://example.com/','http://example.com/products/tea'])
 assert.equal(result.draft.products[0].priceSen.value,1550)
 assert.equal(result.draft.products[0].name.sourceUrl,'http://example.com/products/tea')
})
