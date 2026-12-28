import test from 'node:test'
import assert from 'node:assert/strict'

const bus = new EventTarget()
const ticks = []
const said = []
const sent = []
const element = () => ({ style: {}, dataset: {}, children: [], append() {}, setAttribute() {}, addEventListener() {} })
const frame = { src: 'http://localhost/', dataset: { slot: '0' }, style: { width: '1440px' }, contentWindow: { postMessage() {} }, addEventListener() {} }

globalThis.window = globalThis
globalThis.addEventListener = bus.addEventListener.bind(bus)
globalThis.dispatchEvent = bus.dispatchEvent.bind(bus)
globalThis.setInterval = (tick) => ticks.push(tick)
const later = globalThis.setTimeout
globalThis.setTimeout = (run, wait) => later(run, wait).unref()
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.document = { querySelectorAll: (s) => (s.startsWith('iframe') ? [frame] : []), querySelector: () => null, getElementById: () => null, createElement: element, head: element(), body: element(), addEventListener() {} }
globalThis.location = new URL('http://localhost/')
globalThis.feegaSay = (head, rows) => said.push(...rows)
globalThis.feegaSend = (json) => sent.push(JSON.parse(json))
globalThis.feegaEngine = { linked: true, url: 'ws://localhost', route: '/' }

await import('./area-checks.js')

const fromPage = (data, source = frame.contentWindow) => bus.dispatchEvent(Object.assign(new Event('message'), { data, source }))
const elsewhere = {}
const checked = (path, size, source) => fromPage({ type: 'feega:checked', report: { path, viewport: { w: 1440, h: 900 }, design: { roles: { pageTitle: { size, weight: 700, color: 'rgb(0, 0, 0)' } } } } }, source)

test('the look most pages share is a rule, written in DESIGN.md on request', () => {
  checked('/', 24)
  checked('/pricing', 32)
  checked('/blog/first', 32, elsewhere)
  ticks.forEach((run) => run())

  assert.ok(said.includes('role\tpage title\t32px, weight 700, rgb(0, 0, 0)\t2'))

  globalThis.feegaSend(JSON.stringify({ kind: 'blood-checks', op: 'rules-write' }))
  const written = sent.find((one) => one.kind === 'roles-publish')

  assert.equal(written.block, 'Feega project roles, measured on the live pages. Reuse them. Never make another style for the same role.\n- page title: 32px, weight 700, rgb(0, 0, 0)')
})
