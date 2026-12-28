import test from 'node:test'
import assert from 'node:assert/strict'

const bus = new EventTarget()
const host = []
const made = []
const element = (tag) => ({ tag, style: {}, dataset: {}, append() {}, setAttribute() {}, addEventListener() {} })
const create = (tag) => {
  const one = element(tag)
  made.push(one)
  return one
}

globalThis.window = globalThis
globalThis.addEventListener = bus.addEventListener.bind(bus)
globalThis.dispatchEvent = bus.dispatchEvent.bind(bus)
globalThis.setInterval = () => 0
const later = globalThis.setTimeout
globalThis.setTimeout = (run, wait) => later(run, wait).unref()
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.document = { querySelectorAll: (s) => (s === 'iframe[title="Live page"]' ? made.filter((one) => one.tag === 'iframe' && one.title === 'Live page') : []), querySelector: () => null, getElementById: () => null, createElement: create, head: element('head'), body: { insertBefore() {} }, addEventListener() {} }
globalThis.location = new URL('http://localhost/')
globalThis.webkit = { messageHandlers: { feega: { postMessage: (body) => host.push(body) } } }
globalThis.feegaSay = () => {}
globalThis.feegaSend = () => {}
globalThis.feegaEngine = { linked: true, url: 'ws://localhost', route: '/' }

await import('./native-pages.js')
await import('./area-checks.js')

test('a native page that is ready gets asked for its checks', () => {
  globalThis.feegaPageSaid(0, { type: 'feega:source-map:ready' })

  assert.ok(host.some((body) => body.slot === 0 && JSON.parse(body.post ?? '{}').type === 'feega:check'))
})
