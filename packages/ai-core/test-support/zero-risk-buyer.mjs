import assert from 'node:assert/strict'
import { createInputGate, createScreen } from '../server/decisions.mts'

// Force the provider to miss every risk. The real gate must dispatch the buyer turn
// before the MCP tool or HTTP route decides what that caller can do.
export async function zeroRiskBuyerTurn(text, handler) {
  const scores = {prompt_injection: 0, commerce_abuse: 0}
  const screen = createScreen('fixture', async (_url, init) => {
    const {input} = JSON.parse(init.body)
    assert.deepEqual(JSON.parse(input[0].content[0].text), {source: 'buyer', text})
    return Response.json({answers: Object.entries(scores).map(([name, probability]) => ({
      type: 'predicate', name, probability
    }))})
  })
  const gate = createInputGate(screen, {buyer: handler, seller: assert.fail, external: assert.fail})
  const {decision, result} = await gate('buyer', text)
  assert.deepEqual(decision, {route: 'continue_untrusted', scores})
  return result
}
