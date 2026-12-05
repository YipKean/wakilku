import { load } from 'cheerio'
import { LosslessNumber, parse } from 'lossless-json'
import {
  publicUrl,
  orderingUrl,
  socialUrl,
  emptyDraft,
  collectGaps,
  linkOnly
} from './source.js'
import type { ImportResult, ProductCandidate, Sourced } from './source.js'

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

export function extractDraft(html: string, sourceUrl: string): ImportResult {
  const url = publicUrl(sourceUrl)
  if (!url) return { status: 'failed', reason: 'unsafe_url' }
  const restricted = linkOnly(url)
  if (restricted) return restricted
  const draft = emptyDraft(url)
  const $ = load(html)
  const base = publicUrl($('base[href]').first().attr('href') ?? '', url) ?? url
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
      : socialUrl(target) ? draft.socialDestinations : undefined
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
  $('script[type="application/ld+json" i]').each((_, script) => {
    let data: unknown
    try {
      data = parse($(script).text())
    } catch {
      warn('Malformed JSON-LD skipped')
      return
    }
    const pending = [data]
    while (pending.length) {
      const node = pending.pop()
      if (record(node) && hasType(node, 'Product')) product(node)
      if (record(node) && ['Organization', 'LocalBusiness', 'Store', 'Bakery', 'Restaurant']
        .some((type) => hasType(node, type))) {
        for (const value of [node.sameAs].flat())
          destination(value, 'json-ld', 'Business.sameAs')
      }
      const children = Array.isArray(node)
        ? node
        : record(node)
          ? Object.values(node)
          : []
      for (let i = children.length - 1; i >= 0; i--) {
        if (children[i] && typeof children[i] === 'object')
          pending.push(children[i])
      }
    }
  })
  $('script,style,template,noscript').remove()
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
