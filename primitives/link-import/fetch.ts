import http from 'node:http'
import https from 'node:https'
import dns from 'node:dns'
import { extractDraft } from './extract.js'
import { linkOnly, publicIPv4, publicUrl } from './source.js'
import type { ImportResult } from './source.js'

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

export async function importUrl(raw: string): Promise<ImportResult> {
  let url = publicUrl(raw)
  const signal = AbortSignal.timeout(8000)
  try {
    for (let redirects = 0; ; redirects++) {
      if (!url) return { status: 'failed', reason: 'unsafe_url' }
      const restricted = linkOnly(url)
      if (restricted) return restricted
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
        return extractDraft(Buffer.concat(chunks).toString('utf8'), url.href)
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
