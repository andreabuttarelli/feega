import test from 'node:test'
import assert from 'node:assert/strict'

const bus = new EventTarget()
const ticks = []
const said = []
const element = () => ({ style: {}, dataset: {}, children: [], set innerHTML(_) { this.children = [] }, append(...items) { this.children.push(...items) }, setAttribute() {}, addEventListener() {} })
const surface = { ...element(), layers: [], insertBefore(node) { this.layers.push(node) } }
const frame = { src: 'http://localhost/', dataset: { slot: '0' }, style: { width: '390px' }, contentWindow: { postMessage() {} }, addEventListener() {}, getBoundingClientRect: () => ({ left: 100, top: 100, width: 390, height: 844 }) }

globalThis.window = globalThis
globalThis.addEventListener = bus.addEventListener.bind(bus)
globalThis.dispatchEvent = bus.dispatchEvent.bind(bus)
globalThis.setInterval = (run) => ticks.push(run)
const later = globalThis.setTimeout
globalThis.setTimeout = (run, wait) => later(run, wait).unref()
globalThis.getComputedStyle = () => ({ visibility: 'visible' })
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.document = { querySelectorAll: (s) => (s.startsWith('iframe') ? [frame] : []), querySelector: () => null, getElementById: (id) => (id === 'surface' ? surface : null), createElement: element, head: element(), body: element(), addEventListener() {} }
globalThis.location = new URL('http://localhost/')
globalThis.feegaSay = (head, rows) => said.push(...rows)
globalThis.feegaSend = () => {}
globalThis.feegaEngine = { linked: true, url: 'ws://localhost', route: '/' }

await import('./area-checks.js')

const fromPage = (data) => bus.dispatchEvent(Object.assign(new Event('message'), { data, source: frame.contentWindow }))

test('the canvas has one set of problem markers, drawn by the app', () => {
  fromPage({ type: 'feega:outlined', outline: { elements: [{ src: 'a.svelte:1:1', box: { x: 10, y: 10, w: 20, h: 20 } }] } })
  fromPage({ type: 'feega:checked', report: { path: '/', viewport: { w: 390, h: 844 }, design: { noAlt: ['a.svelte:1:1'] } } })
  ticks.forEach((run) => run())

  assert.ok(said.some((row) => row.startsWith('snapshot\t')))
  assert.deepEqual(surface.layers, [])
  assert.deepEqual(said.filter((row) => row.startsWith('ppin\t')), [])
})
