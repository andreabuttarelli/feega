import test from 'node:test'
import assert from 'node:assert/strict'

const bus = new EventTarget()
const ticks = []
const element = () => ({ style: {}, dataset: {}, children: [], set innerHTML(_) { this.children = [] }, append(...items) { this.children.push(...items) }, setAttribute() {}, addEventListener() {} })
const surface = { ...element(), layer: null, insertBefore(node) { this.layer = node } }
const page = { visibility: 'visible' }
const frame = { src: 'http://localhost/', dataset: { slot: '0' }, style: { width: '390px' }, contentWindow: { postMessage() {} }, addEventListener() {}, getBoundingClientRect: () => ({ left: 100, top: 100, width: 390, height: 844 }) }

globalThis.window = globalThis
globalThis.addEventListener = bus.addEventListener.bind(bus)
globalThis.dispatchEvent = bus.dispatchEvent.bind(bus)
globalThis.setInterval = (tick) => ticks.push(tick)
const later = globalThis.setTimeout
globalThis.setTimeout = (run, wait) => later(run, wait).unref()
globalThis.getComputedStyle = () => page
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.document = { querySelectorAll: (s) => (s.startsWith('iframe') ? [frame] : []), querySelector: () => null, getElementById: (id) => (id === 'surface' ? surface : null), createElement: element, head: element(), body: element(), addEventListener() {} }
globalThis.location = new URL('http://localhost/')
globalThis.feegaSay = () => {}
globalThis.feegaSend = () => {}
globalThis.feegaEngine = { linked: true, url: 'ws://localhost', route: '/' }

await import('./area-checks.js')

const fromPage = (data) => bus.dispatchEvent(Object.assign(new Event('message'), { data, source: frame.contentWindow }))
const tick = () => ticks.forEach((run) => run())
const shown = () => (surface.layer.style.display === 'none' ? 0 : surface.layer.children.length)

fromPage({ type: 'feega:outlined', outline: { elements: [{ src: 'a.svelte:1:1', box: { x: 10, y: 10, w: 20, h: 20 } }] } })
fromPage({ type: 'feega:checked', report: { path: '/', viewport: { w: 390, h: 844 }, design: { noAlt: ['a.svelte:1:1'] } } })

test('problem pins leave with their page', () => {
  tick()
  assert.equal(shown(), 1)

  page.visibility = 'hidden'
  tick()
  assert.equal(shown(), 0)

  page.visibility = 'visible'
  tick()
  assert.equal(shown(), 1)
})

test('a problem pin under a menu or dialog is not drawn', () => {
  globalThis.feegaUncovered = () => false
  tick()
  assert.equal(shown(), 0)

  globalThis.feegaUncovered = () => true
  tick()
  assert.equal(shown(), 1)
})
