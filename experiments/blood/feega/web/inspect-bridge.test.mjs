import test from 'node:test'
import assert from 'node:assert/strict'

const bus = new EventTarget()
const said = []
const sent = []

globalThis.window = globalThis
globalThis.addEventListener = bus.addEventListener.bind(bus)
globalThis.dispatchEvent = bus.dispatchEvent.bind(bus)
globalThis.setInterval = () => 0
globalThis.document = { querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, createElement: () => ({ style: {} }), head: { append() {} }, addEventListener() {}, fullscreenElement: null }
globalThis.location = new URL('http://localhost/')
globalThis.feegaSay = (head, rows) => said.push([head, ...rows])
globalThis.feegaSend = (json) => sent.push(JSON.parse(json))

await import('./area-keys.js')
await import('./area-inspector.js')
await import('./area-sheet.js')

const press = (code, shiftKey = false) => {
  said.length = 0
  bus.dispatchEvent(Object.assign(new Event('keydown'), { code, key: code, shiftKey, metaKey: false, ctrlKey: false, altKey: false }))

  return said
}

test('the canvas zoom keys of dev reach the app', () => {
  assert.deepEqual(press('Equal'), [['keys', 'zoom\tin']])
  assert.deepEqual(press('NumpadAdd'), [['keys', 'zoom\tin']])
  assert.deepEqual(press('Minus'), [['keys', 'zoom\tout']])
  assert.deepEqual(press('Digit0'), [['keys', 'zoom\tfit']])
  assert.deepEqual(press('Digit0', true), [['keys', 'zoom\tactual']])
  assert.deepEqual(press('Digit1', true), [['keys', 'zoom\tfit']])
})

test('a component prop edit reports focus_props_changed', () => {
  bus.dispatchEvent(new Event('feega-engine'))
  sent.length = 0
  globalThis.feegaSend(JSON.stringify({ kind: 'apply-props', ask: { set: { size: 'lg' }, remove: [] } }))
  globalThis.feegaSend(JSON.stringify({ kind: 'apply-props', ask: { set: { disabled: 'true' }, remove: ['wide'] } }))
  const usage = sent.filter((m) => m.kind === 'usage')

  assert.deepEqual(usage, [
    { kind: 'usage', event: 'focus_props_changed', dims: { control: 'select', prop_count: 1 } },
    { kind: 'usage', event: 'focus_props_changed', dims: { control: 'toggle', prop_count: 2 } }
  ])
  assert.equal(sent.filter((m) => m.kind === 'apply-props').length, 2)
})

test('the chat composer under the open sheet is hidden', () => {
  const composer = { tag: 'textarea', placeholder: 'ask Feego', style: {} }
  const ask = { tag: 'input', placeholder: 'ask Feego about this link', style: {} }
  const matches = (selector) => [composer, ask].filter((el) => selector.split(',').some((part) => {
    const [, tag, prefix, text] = part.trim().match(/^(\w+)\[placeholder(\^?)="(.*)"\]$/) ?? []
    return el.tag === tag && (prefix ? el.placeholder.startsWith(text) : el.placeholder === text)
  }))
  const before = globalThis.document
  globalThis.document = { ...before, querySelector: (s) => matches(s)[0] ?? null, querySelectorAll: (s) => (s.includes('placeholder') ? matches(s) : []) }
  bus.dispatchEvent(Object.assign(new Event('feega-picked'), { detail: null }))
  globalThis.document = before

  assert.equal(composer.style.visibility, 'hidden')
})
