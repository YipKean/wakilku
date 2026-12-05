export type Route = 'continue_untrusted' | 'hold' | 'block'
export type ExternalScreen = (text: string) => Promise<Route>
export const maxItemLength = 8000

// Only the server-held external credential is sent, and only to the local Decision API.
export const screenExternal: ExternalScreen = async text => {
  const token = process.env.WAKILKU_DECISION_EXTERNAL_TOKEN
  const port = Number(process.env.WAKILKU_DECISION_PORT ?? 4313)
  if (!token || !Number.isInteger(port) || port < 1 || port > 65535) return 'hold'
  const response = await fetch(`http://127.0.0.1:${port}/v1/decisions`, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(4000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text })
  })
  if (response.status !== 200) return 'hold'
  const body = await response.json()
  if (body?.success !== true || body.data?.policy_version !== 'wakilku-screen-v2') return 'hold'
  if (body.data.route === 'block') return 'block'
  return body.data.route === 'continue_untrusted' && body.data.reason_code === 'below_threshold'
    ? 'continue_untrusted' : 'hold'
}

export async function checkItem(text: string, screen: ExternalScreen): Promise<Route> {
  if (!text.trim() || text.length > maxItemLength) return 'hold'
  try {
    const route = await screen(text)
    return route === 'continue_untrusted' || route === 'block' ? route : 'hold'
  } catch {
    return 'hold'
  }
}
