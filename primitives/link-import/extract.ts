import { load } from 'cheerio'
import { LosslessNumber, parse, stringify } from 'lossless-json'
import {
  publicUrl,
  orderingUrl,
  socialUrl,
  mapUrl,
  emptyDraft,
  collectGaps,
  linkOnly,
  isLinkOnly
} from './source.js'
import type { ImportResult, ProductCandidate, Sourced } from './source.js'
import { checkItem, maxItemLength, screenExternal, type ExternalScreen } from './screen.js'

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
function hasType(node: Record<string, unknown>, type: string) {
  return [node['@type']]
    .flat()
    .some(
      (value) =>
        value === type ||
        value === 'https://schema.org/' + type ||
        value === 'http://schema.org/' + type
    )
}

function clean(value: unknown): string {
  if (typeof value !== 'string') return ''
  let text = value
  if (value.includes('<')) {
    const fragment = load(value, {}, false)
    fragment('script,style,template,noscript').remove()
    text = fragment.root().text()
  }
  return text.replace(/\s+/g, ' ').trim().slice(0, 2048)
}

function sen(raw: unknown): number | undefined {
  const decimal = raw instanceof LosslessNumber ? raw.toString() : raw
  if (typeof decimal !== 'string' || !/^\d{1,14}(\.\d{1,2})?$/.test(decimal))
    return
  const [whole, fraction = ''] = decimal.split('.')
  const amount = Number(whole + fraction.padEnd(2, '0'))
  return Number.isSafeInteger(amount) ? amount : undefined
}

const productFields = ['@type', 'name', 'description', 'image', 'url', 'contentUrl', 'offers',
  'price', 'priceCurrency', 'priceSpecification', 'referenceQuantity', 'value', 'unitText', 'availability']

// Keep only inputs consumed by the static extractor plus the public product description.
// The extractor receives this projection, so discarded markup cannot re-enter a draft.
function pageInputs(html: string, url: URL) {
  const document = load(html)
  const sameAs: string[] = []
  const products: string[] = []
  const merchant = { name: "", description: "", address: "", map: "" }
  let malformed = false
  const base = publicUrl(document('base[href]').first().attr('href') ?? '', url) ?? url
  for (const script of document('script[type="application/ld+json" i]').toArray()) {
    let data: unknown
    try {
      data = parse(document(script).text())
    } catch {
      malformed = true
      continue
    }
    const pending = [data]
    while (pending.length) {
      const node = pending.pop()
      if (!record(node) && !Array.isArray(node)) continue
      if (record(node) && hasType(node, 'Product')) {
        if (products.length === 24) return
        const text = stringify(node, productFields)!
        if (text.length > maxItemLength) return
        products.push(text)
      }
      if (record(node) && ['Organization', 'LocalBusiness', 'Store', 'Bakery', 'Restaurant']
        .some(type => hasType(node, type))) {
        merchant.name ||= clean(node.name)
        merchant.description ||= clean(node.description)
        const address = node.address
        if (record(address)) merchant.address ||= ['streetAddress','addressLocality','addressRegion','postalCode','addressCountry'].map(key => clean(address[key])).filter(Boolean).join(', ')
        const map = typeof node.hasMap === 'string' && publicUrl(node.hasMap, base)
        if (map && mapUrl(map)) merchant.map ||= map.href
        for (const value of [node.sameAs].flat()) {
          const target = typeof value === 'string' && publicUrl(value, base)
          if (target && (socialUrl(target) || orderingUrl(target))) sameAs.push(target.href)
        }
      }
      const children = Object.values(node)
      for (let index = children.length - 1; index >= 0; index--) {
        if (children[index] && typeof children[index] === 'object') pending.push(children[index])
      }
    }
  }

  document('script,style,template,noscript').remove()
  const page = load('', {}, false)
  let markupLength = 0
  const selectors = ['title', 'h1', 'h2', 'h3', 'meta[property="og:site_name"]', 'meta[property="og:title"]',
    'meta[name="description"]', 'meta[property="og:description"]', 'link[rel~="me"][href]', 'a[href]']
  for (const element of document(selectors.join(',')).toArray()) {
    const original = document(element)
    const tag = original.prop('tagName')!.toLowerCase()
    const copy = page('<' + tag + '>')
    if (tag === 'a' || tag === 'link') {
      const target = publicUrl(original.attr('href')!, base)
      if (!target || !(target.origin === url.origin || orderingUrl(target) || socialUrl(target) || mapUrl(target))) continue
      copy.attr('href', target.href)
      if (tag === 'link') copy.attr('rel', 'me')
    }
    if (tag === 'meta') {
      for (const field of ['property', 'name', 'content']) {
        const value = original.attr(field)
        if (value !== undefined) copy.attr(field, value)
      }
    } else if (tag !== 'link') {
      copy.text(original.text() || original.attr('aria-label') || '')
    }
    const region = tag === 'a' && original.closest('nav,header,footer').prop('tagName')?.toLowerCase()
    const fragment = region ? page('<' + region + '>').append(copy) : copy
    markupLength += fragment.toString().length
    if (markupLength > maxItemLength) return
    page.root().append(fragment)
  }
  return { page, base, sameAs, products, merchant, malformed }
}

export async function extractDraft(html: string, sourceUrl: string, screen: ExternalScreen = screenExternal): Promise<ImportResult> {
  const url = publicUrl(sourceUrl)
  if (!url) return { status: 'failed', reason: 'unsafe_url' }
  if (isLinkOnly(url)) {
    const route = await checkItem(url.href, screen)
    return route === 'continue_untrusted' ? linkOnly(url)! : stopped(route)
  }
  if (Buffer.byteLength(html) > 1_048_576) return { status: 'failed', reason: 'body_limit' }
  const inputs = pageInputs(html, url)
  if (!inputs) return stopped('hold')
  const { page, base, sameAs, products } = inputs
  const shared = JSON.stringify({ source_url: url.href, base_url: base.href, markup: page.html(), merchant: inputs.merchant, sameAs })
  for (const item of [shared, ...products]) {
    const route = await checkItem(item, screen)
    if (route !== 'continue_untrusted') return stopped(route)
  }
  return extractClearedPage(url, inputs)
}

function stopped(route: 'hold' | 'block'): ImportResult {
  return { status: 'failed', reason: route === 'block' ? 'import_blocked' : 'import_held' }
}

function extractClearedPage(url: URL, { page: $, base, products, sameAs, merchant, malformed }: NonNullable<ReturnType<typeof pageInputs>>): ImportResult {
  const draft = emptyDraft(url)
  const destinations = new Set<string>()
  function sourced<T>(
    value: T,
    method: Sourced<T>['method'],
    evidence: string
  ): Sourced<T> {
    return {
      value,
      sourceUrl: draft.sourceUrl,
      method,
      evidence: evidence.slice(0, 160)
    }
  }
  function warn(message: string) {
    if (!draft.warnings.includes(message)) draft.warnings.push(message)
  }
  function destination(raw: unknown, method: Sourced<string>['method'], evidence: string) {
    const target = typeof raw === 'string' && publicUrl(raw.trim(), base)
    if (!target || destinations.has(target.href)) return
    const collection = orderingUrl(target)
      ? draft.orderingDestinations
      : socialUrl(target) ? draft.socialDestinations : mapUrl(target) ? draft.mapDestinations : undefined
    if (!collection) return
    destinations.add(target.href)
    collection.push(sourced(target.href, method, evidence))
  }
  function product(node: Record<string, unknown>) {
    const name = clean(node.name)
    if (!name) {
      warn('Product without a name skipped')
      return
    }
    const item: ProductCandidate = {
      name: sourced(name, 'json-ld', 'Product.name: ' + name)
    }
    const description = clean(node.description)
    if (description) item.description = sourced(description, 'json-ld', 'Product.description')
    const image = Array.isArray(node.image) ? node.image[0] : node.image
    const path = record(image) ? (image.contentUrl ?? image.url) : image
    const imageUrl =
      typeof path === 'string' && path.trim() && publicUrl(path, base)
    if (imageUrl)
      item.image = sourced(imageUrl.href, 'json-ld', 'Product.image')
    const offers = Array.isArray(node.offers) ? node.offers : [node.offers]
    const offer = offers[0]
    if (offers.length === 1 && record(offer) && hasType(offer, 'Offer')) {
      const spec = offer.priceSpecification
      const unitSpec =
        record(spec) && hasType(spec, 'UnitPriceSpecification')
          ? spec
          : undefined
      const quoted = offer.price === undefined && unitSpec ? unitSpec : offer
      const price =
        quoted.priceCurrency === 'MYR' ? sen(quoted.price) : undefined
      if (price !== undefined)
        item.priceSen = sourced(
          price,
          'json-ld',
          'price: MYR ' + String(quoted.price)
        )
      else if (quoted.price !== undefined)
        warn('Unsupported currency or amount')
      const quantity = unitSpec?.referenceQuantity
      if (
        price !== undefined &&
        unitSpec?.priceCurrency === 'MYR' &&
        sen(unitSpec.price) === price &&
        record(quantity) &&
        (quantity.value === '1' ||
          (quantity.value instanceof LosslessNumber &&
            quantity.value.toString() === '1'))
      ) {
        const unit = clean(quantity.unitText)
        if (unit)
          item.unit = sourced(
            unit,
            'json-ld',
            'UnitPriceSpecification.referenceQuantity: 1 ' + unit
          )
      }
      const availability = clean(offer.availability)
      if (
        /^(?:https?:\/\/schema\.org\/)?(?:InStock|OutOfStock|LimitedAvailability|PreOrder|SoldOut|BackOrder|Discontinued)$/.test(
          availability
        )
      )
        item.availability = sourced(
          availability,
          'json-ld',
          'Offer.availability: ' + availability
        )
    } else if (node.offers)
      warn('Multiple or unsupported offers require review')
    draft.products.push(item)
  }
  if (merchant.name) draft.businessName = sourced(merchant.name, 'json-ld', 'Business.name')
  if (merchant.description) draft.description = sourced(merchant.description, 'json-ld', 'Business.description')
  if (merchant.address) draft.address = sourced(merchant.address, 'json-ld', 'Business.address (unverified)')
  destination(merchant.map, 'json-ld', 'Business.hasMap')
  if (malformed) warn('Malformed JSON-LD skipped')
  for (const text of products) product(parse(text) as Record<string, unknown>)
  for (const value of sameAs) destination(value, 'json-ld', 'Business.sameAs')
  for (const [key, selectors] of [
    [
      'businessName',
      [
        'meta[property="og:site_name"]',
        'meta[property="og:title"]',
        'h1',
        'title'
      ]
    ],
    [
      'description',
      ['meta[name="description"]', 'meta[property="og:description"]']
    ]
  ] as const) {
    if (draft[key]) continue
    for (const selector of selectors) {
      const element = $(selector).first()
      const value = clean(element.attr('content') ?? element.text())
      if (!value) continue
      draft[key] = sourced(
        value,
        selector === 'h1' ? 'heading' : 'metadata',
        selector + ': ' + value
      )
      break
    }
  }
  $('h1,h2,h3').slice(0, 30).each((_, element) => {
    const text = clean($(element).text())
    if (text) draft.siteStructure.sections.push(sourced(text, 'heading', element.tagName))
  })
  $('link[rel~="me"][href]').each((_, element) => {
    destination($(element).attr('href'), 'metadata', 'link[rel=me]')
  })
  const pages = new Set<string>()
  $('a[href]').each((_, element) => {
    const href = $(element).attr('href')?.trim()
    const target = href && publicUrl(href, base)
    if (!target) return
    const label = clean($(element).text() || $(element).attr('aria-label'))
    const container = $(element).closest('footer,nav,header')
    const region = container.is('footer') ? 'footer' : container.is('nav') ? 'nav'
      : container.is('header') ? 'header' : undefined
    destination(href, 'link', [region, label || target.hostname].filter(Boolean).join(': '))
    if (target.origin !== url.origin || draft.siteStructure.pages.length >= 30) return
    const hint = `${target.pathname} ${label}`.toLowerCase()
    const kind = /\b(contact|hubungi)\b/.test(hint) ? 'contact'
      : /\b(about|story|tentang)\b/.test(hint) ? 'about'
        : /\b(shop|menu|products?|catalogue|catalog|kedai|produk)\b/.test(hint) ? 'catalogue' : undefined
    target.hash = ''
    const current = new URL(url); current.hash = ''
    if (!kind || target.href === current.href || pages.has(target.href)) return
    pages.add(target.href)
    draft.siteStructure.pages.push(sourced({ url: target.href, kind, label }, 'link', label || target.pathname))
  })
  collectGaps(draft)
  return draft.businessName ||
    draft.description ||
    draft.products.length ||
    draft.orderingDestinations.length ||
    draft.socialDestinations.length ||
    draft.siteStructure.pages.length
    ? { status: 'draft', draft }
    : { status: 'needs_input', reason: 'no_candidates', draft }
}
