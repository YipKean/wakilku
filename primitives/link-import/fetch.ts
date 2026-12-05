import http from 'node:http'
import https from 'node:https'
import dns from 'node:dns'
import { extractDraft } from './extract.js'
import { collectGaps, isLinkOnly, publicIPv4, publicUrl } from './source.js'
import type { ImportResult } from './source.js'
import { screenExternal, type ExternalScreen } from './screen.js'

const maxBytes = 1_048_576
const redirectCodes = [301, 302, 303, 307, 308]

function request(url: URL, signal: AbortSignal): Promise<http.IncomingMessage> {
  const transport = url.protocol === 'https:' ? https : http
  return new Promise((resolve, reject) => {
    transport
      .get(
        url,
        {
          signal,
          agent: false,
          family: 4,
          headers: { Accept: 'text/html', 'Accept-Encoding': 'identity' },
          lookup(host, _, callback) {
            dns.lookup(host, { family: 4, all: true }, (error, addresses) => {
              if (error) return callback(error, '', 4)
              if (
                !addresses.length ||
                !addresses.every((answer) => publicIPv4(answer.address))
              )
                return callback(new Error('unsafe_address'), '', 4)
              callback(null, addresses[0].address, 4)
            })
          }
        },
        resolve
      )
      .once('error', reject)
  })
}

async function importPage(raw: string, signal: AbortSignal, screen: ExternalScreen, origin?: string): Promise<ImportResult> {
  let url = publicUrl(raw)
  try {
    for (let redirects = 0; ; redirects++) {
      if (!url) return { status: 'failed', reason: 'unsafe_url' }
      if (origin && url.origin !== origin)
        return { status: 'failed', reason: 'cross_origin_redirect' }
      if (isLinkOnly(url)) return extractDraft('', url.href, screen)
      const response = await request(url, signal)
      try {
        const status = response.statusCode ?? 0
        if (redirectCodes.includes(status) && response.headers.location) {
          if (redirects >= 3)
            return { status: 'failed', reason: 'redirect_limit' }
          url = publicUrl(response.headers.location, url)
          continue
        }
        if (status < 200 || status >= 300)
          return { status: 'failed', reason: 'http_' + status }
        if (
          response.headers['content-type']
            ?.split(';')[0]
            .trim()
            .toLowerCase() !== 'text/html'
        )
          return { status: 'failed', reason: 'non_html' }
        if (
          response.headers['content-encoding'] &&
          response.headers['content-encoding'] !== 'identity'
        )
          return { status: 'failed', reason: 'unsupported_encoding' }
        const chunks: Buffer[] = []
        let size = 0
        for await (const chunk of response) {
          size += chunk.length
          if (size > maxBytes) return { status: 'failed', reason: 'body_limit' }
          chunks.push(chunk)
        }
        return extractDraft(Buffer.concat(chunks).toString('utf8'), url.href, screen)
      } finally {
        response.destroy()
      }
    }
  } catch (error) {
    const reason = signal.aborted
      ? 'timeout'
      : error instanceof Error && error.message === 'unsafe_address'
        ? 'unsafe_url'
        : 'network_error'
    return { status: 'failed', reason }
  }
}

export async function importUrl(raw: string, screen: ExternalScreen = screenExternal, options: { discoverProducts?: boolean } = {}): Promise<ImportResult> {
  const signal = AbortSignal.timeout(8000)
  const result = await importPage(raw, signal, screen)
  if (result.status === 'failed' || (result.status === 'needs_input' && result.reason === 'link_only'))
    return result
  const draft = result.draft
  const origin = new URL(draft.sourceUrl).origin
  const visited = new Set([draft.sourceUrl])
  const pages = draft.siteStructure.pages
    .filter(({ value }) => value.kind === 'contact' || value.kind === 'about')
    .slice(0, 2)
  if (options.discoverProducts && !draft.products.length) pages.push(...draft.siteStructure.pages
    .filter(({ value }) => value.kind === 'catalogue' && !new URL(value.url).search && !/cart|checkout|logout|delete/i.test(value.url))
    .sort((a,b) => Number(/\/products?\/[^/]+/.test(b.value.url)) - Number(/\/products?\/[^/]+/.test(a.value.url))).slice(0,2))
  for (const page of pages) {
    if (visited.has(page.value.url)) continue
    visited.add(page.value.url)
    const child = await importPage(page.value.url, signal, screen, origin)
    if (child.status === 'failed') {
      draft.warnings.push(`Discovery page unavailable: ${page.value.url} (${child.reason})`)
      continue
    }
    visited.add(child.draft.sourceUrl)
    if (!draft.address && child.draft.address) draft.address = child.draft.address
    const names = new Set(draft.products.map(p => p.name.value))
    for (const product of child.draft.products) {
      if (!names.has(product.name.value) && draft.products.length < 30) {draft.products.push(product); names.add(product.name.value)}
    }
    for (const key of ['socialDestinations', 'orderingDestinations', 'mapDestinations'] as const) {
      const known = new Set(draft[key].map(({ value }) => value))
      for (const candidate of child.draft[key]) {
        if (!known.has(candidate.value)) {
          draft[key].push(candidate)
          known.add(candidate.value)
        }
      }
    }
  }
  collectGaps(draft)
  return draft.socialDestinations.length || draft.orderingDestinations.length
    ? { status: 'draft', draft } : result
}
