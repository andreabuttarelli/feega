import assert from 'node:assert/strict'
import { test } from 'node:test'

const said = []
const heard = new EventTarget()
globalThis.addEventListener = heard.addEventListener.bind(heard)
globalThis.document = { createElement: () => ({ getContext: () => ({ measureText: (text) => ({ width: text.length * 7 }) }) }), fonts: { ready: Promise.resolve() } }

await import('./area-tabs.js')
await Promise.resolve()

test('tab label widths measured before the engine is up still reach the editor', () => {
  globalThis.feegaSay = (head, rows) => said.push(...rows)
  heard.dispatchEvent(new CustomEvent('feega-message', { detail: { kind: 'app', route: '/' } }))

  assert.equal(said.includes('label\tsystem\t91.00'), true)
})
