import { createRequire } from 'node:module'

const playwright = createRequire(new URL('../../../x.js', import.meta.url))('playwright')
const [url = 'http://localhost:4790/', engine = 'webkit', only] = process.argv.slice(2)
const VIEW = { width: 1440, height: 900 }
const SECONDS = 4000
const IDLE_PAINTS_PER_SECOND = 1
const DOCK = { select: [851, 844], layers: [881, 844] }

function probe() {
  const log = (window.__loops = { paints: [], sent: {}, got: {} })
  const add = (map, key) => { map[key] = (map[key] || 0) + 1 }
  addEventListener('message', (e) => add(log.got, String(e.data?.type ?? e.data?.kind ?? typeof e.data)), true)
  if (window !== top) return

  let drawn = 0
  const queue = window.GPUQueue?.prototype
  if (queue) {
    const submit = queue.submit
    queue.submit = function (...args) { drawn++; return submit.apply(this, args) }
  }
  let cause = 'start'
  let since = 0
  let last = ''
  const mark = (name) => { cause = name; since = performance.now() }
  for (const type of ['wheel', 'pointermove', 'pointerdown', 'pointerup', 'keydown', 'resize']) addEventListener(type, () => mark(type), true)
  addEventListener('message', (e) => mark('page:' + (e.data?.type ?? '?')), true)
  addEventListener('feega-message', (e) => mark('engine:' + (e.detail?.kind ?? '?')), true)

  const raf = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = (run) => raf((t) => { mark('animation'); run(t) })
  const timeout = window.setTimeout.bind(window)
  window.setTimeout = (run, ms, ...rest) => timeout(typeof run === 'function' ? (...args) => { mark(`timer ${ms ?? 0}ms`); run(...args) } : run, ms, ...rest)

  let say
  Object.defineProperty(window, 'feegaSay', { configurable: true, get: () => say, set: (f) => { say = (head, rows) => { mark('say:' + head); return f(head, rows) } } })

  const sendSocket = WebSocket.prototype.send
  WebSocket.prototype.send = function (data) {
    try { add(log.sent, JSON.parse(data).kind) } catch { add(log.sent, 'binary') }
    return sendSocket.call(this, data)
  }

  const hash = (h, bytes) => { for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 16777619); return h }
  const bytesOf = (view, size) => view ? new Uint8Array(view.buffer, view.byteOffset, size) : []
  const text = new TextEncoder()
  let lastFrame
  Object.defineProperty(window, 'lastF', {
    configurable: true,
    get: () => lastFrame,
    set: (frame) => {
      lastFrame = frame
      const ms = since ? performance.now() - since : 0
      since = 0
      let h = hash(2166136261, bytesOf(frame.quads, (frame.count || 0) * 80))
      h = hash(h, bytesOf(frame.strokes, (frame.strokeCount || 0) * 64))
      h = hash(h, text.encode(JSON.stringify([frame.runs, frame.surfaces])))
      log.paints.push({ cause, ms, same: h === last, drawn, shapes: frame.count, labels: frame.runs?.length ?? 0 })
      last = h
      drawn = 0
    }
  })
}

const browser = await playwright[engine].launch()
const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2 })
await context.addInitScript(probe)
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)))
await page.goto(url)
await page.waitForTimeout(12000)

const reset = () => Promise.all(page.frames().map((f) => f.evaluate(() => { const l = window.__loops; l.paints.length = 0; l.sent = {}; l.got = {} }).catch(() => {})))
const top3 = (map) => Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ×${v}`).join(', ') || '-'

const loops = []
async function scenario(name, idle, act) {
  if (only && !idle && name !== only) return act()
  await reset()
  const began = Date.now()
  await act()
  const seconds = (Date.now() - began) / 1000
  const ui = await page.evaluate(() => window.__loops)
  const pages = {}
  for (const f of page.frames().slice(1)) {
    const got = await f.evaluate(() => window.__loops?.got ?? {}).catch(() => ({}))
    for (const [k, v] of Object.entries(got)) pages[k] = (pages[k] || 0) + v
  }
  const causes = {}
  const wasted = {}
  for (const p of ui.paints) {
    causes[p.cause] = (causes[p.cause] || 0) + 1
    if (p.same) wasted[p.cause] = (wasted[p.cause] || 0) + 1
  }
  const ms = ui.paints.map((p) => p.ms).filter(Boolean).sort((a, b) => a - b)
  const last = ui.paints.at(-1)
  const looping = idle && ui.paints.length / seconds > IDLE_PAINTS_PER_SECOND
  if (looping) loops.push(name)
  console.log(`${looping ? 'LOOP ' : ''}${name} (${seconds.toFixed(1)}s): ${ui.paints.length} paints, ${ui.paints.filter((p) => p.same).length} changed nothing, ${ui.paints.filter((p) => p.drawn).length} drawn on the GPU`)
  if (ui.paints.length) console.log(`   why: ${top3(causes)}\n   wasted: ${top3(wasted)}\n   ms per paint: median ${(ms[ms.length >> 1] ?? 0).toFixed(1)}, p95 ${(ms[Math.floor(ms.length * 0.95)] ?? 0).toFixed(1)} | ${last.shapes} shapes, ${last.labels} labels`)
  console.log(`   ui→engine: ${top3(ui.sent)}\n   ui→pages: ${top3(pages)}`)
}

const wait = () => page.waitForTimeout(SECONDS)
const repeat = async (step) => { for (let i = 0; i < 60; i++) { await step(i); await page.waitForTimeout(16) } }
const hover = () => repeat((i) => page.mouse.move(700 + ((i * 17) % 400), 250 + ((i * 11) % 300)))
const pan = () => repeat((i) => page.mouse.wheel(i % 20 < 10 ? 12 : -12, 0))

await scenario('idle', true, wait)
await scenario('hover', false, hover)
await scenario('pan', false, pan)
await scenario('select mode', false, async () => { await page.mouse.click(...DOCK.select); await page.waitForTimeout(1500) })
await scenario('select element', false, async () => { await page.mouse.click(800, 300); await page.waitForTimeout(2500) })
await scenario('idle selected', true, wait)
await scenario('hover selected', false, hover)
await scenario('pan selected', false, async () => { await page.mouse.move(800, 450); await pan() })
await scenario('open layers', false, async () => { await page.mouse.click(...DOCK.layers); await page.waitForTimeout(1500) })
await scenario('idle layers', true, wait)

console.log(errors.length ? `page errors: ${errors.length}, first: ${errors[0]}` : 'no page errors')
console.log(loops.length ? `LOOPS in: ${loops.join(', ')}` : 'no idle loops')
await browser.close()
process.exit(loops.length ? 1 : 0)
