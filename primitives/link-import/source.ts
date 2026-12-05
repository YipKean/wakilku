import { isIP } from 'node:net'
import ipaddr from 'ipaddr.js'

export type Sourced<T> = {
  value: T
  sourceUrl: string
  method: 'json-ld' | 'metadata' | 'heading' | 'link' | 'supplied-url'
  evidence: string
}
export type ProductCandidate = {
  name: Sourced<string>
  priceSen?: Sourced<number>
  description?: Sourced<string>
  unit?: Sourced<string>
  image?: Sourced<string>
  availability?: Sourced<string>
}
export type Draft = {
  sourceUrl: string
  businessName?: Sourced<string>
  description?: Sourced<string>
  address?: Sourced<string>
  mapDestinations: Sourced<string>[]
  products: ProductCandidate[]
  orderingDestinations: Sourced<string>[]
  socialDestinations: Sourced<string>[]
  siteStructure: {
    sections: Sourced<string>[]
    pages: Sourced<{ url: string; kind: 'contact' | 'about' | 'catalogue'; label: string }>[]
  }
  missingFields: string[]
  warnings: string[]
}
export type ImportResult =
  | { status: 'draft'; draft: Draft }
  | {
      status: 'needs_input'
      reason: 'link_only' | 'no_candidates'
      draft: Draft
    }
  | { status: 'failed'; reason: string }

export function publicIPv4(ip: string) {
  return isIP(ip) === 4 && ipaddr.parse(ip).range() === 'unicast'
}

export function publicUrl(raw: string, base?: URL): URL | undefined {
  try {
    const url = new URL(raw, base)
    const host = url.hostname.toLowerCase().replace(/\.$/, '')
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.port ||
      !host.includes('.') ||
      /\.(?:localhost|local|internal|home|lan|home\.arpa)$/.test(host) ||
      (isIP(host) && !publicIPv4(host))
    )
      return
    url.hostname = host
    return url
  } catch {
    return
  }
}

function matches(host: string, domain: string) {
  return host === domain || host.endsWith('.' + domain)
}

export function orderingUrl(url: URL) {
  return [
    'wa.me',
    'whatsapp.com',
    'shope.ee',
    'shopee.com.my',
    'shopee.com',
    'shopee.sg',
    'shopee.ph',
    'shopee.co.id',
    'shopee.co.th',
    'shopee.vn',
    'shopee.com.br'
  ].some((domain) => matches(url.hostname, domain))
}

export function socialUrl(url: URL) {
  return ['instagram.com', 'facebook.com', 'fb.com', 'fb.me', 'tiktok.com']
    .some((domain) => matches(url.hostname, domain))
}

export function emptyDraft(url: URL): Draft {
  return {
    sourceUrl: url.href,
    products: [],
    mapDestinations: [],
    orderingDestinations: [],
    socialDestinations: [],
    siteStructure: { sections: [], pages: [] },
    missingFields: [],
    warnings: []
  }
}

export function collectGaps(draft: Draft) {
  draft.missingFields = []
  if (!draft.businessName) draft.missingFields.push('businessName')
  if (!draft.description) draft.missingFields.push('description')
  if (!draft.orderingDestinations.length)
    draft.missingFields.push('orderingDestinations')
  if (!draft.products.length) draft.missingFields.push('products')
  draft.products.forEach((product, index) => {
    for (const field of ['priceSen', 'unit', 'availability'] as const) {
      if (!product[field])
        draft.missingFields.push(`products[${index}].${field}`)
    }
  })
}

export function isLinkOnly(url: URL): boolean {
  return orderingUrl(url) || socialUrl(url) ||
    ['linktr.ee', 'linktree.com'].some(domain => matches(url.hostname, domain))
}

export function linkOnly(url: URL): ImportResult | undefined {
  if (!isLinkOnly(url)) return
  const order = orderingUrl(url)
  const social = socialUrl(url)
  const draft = emptyDraft(url)
  if (order || social)
    (order ? draft.orderingDestinations : draft.socialDestinations).push({
      value: url.href,
      sourceUrl: url.href,
      method: 'supplied-url',
      evidence: url.hostname
    })
  collectGaps(draft)
  return { status: 'needs_input', reason: 'link_only', draft }
}

export function mapUrl(url: URL) {
  return url.protocol === 'https:' && (
    (['google.com','www.google.com','maps.google.com','google.com.my','www.google.com.my'].includes(url.hostname) && (url.hostname.startsWith('maps.') || /^\/maps(?:\/|$)/.test(url.pathname))) ||
    (url.hostname === 'maps.app.goo.gl') ||
    (url.hostname === 'maps.apple.com') ||
    (['waze.com','www.waze.com'].includes(url.hostname) && /^\/(?:ul|live-map)(?:\/|$)/.test(url.pathname)) ||
    (['bing.com','www.bing.com'].includes(url.hostname) && /^\/maps(?:\/|$)/.test(url.pathname)))
}
