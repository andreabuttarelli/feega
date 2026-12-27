import { spawn, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, readFileSync, appendFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import net from 'node:net'
import zlib from 'node:zlib'

const require = createRequire(import.meta.url)
const { chromium, webkit } = require('playwright')
const sharp = require('sharp')

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const ORIGINAL_URL = 'http://127.0.0.1:4791'
const VIEWPORT = { width: 1024, height: 720 }
const DPR = 2
const LOAD_RUNS = 10
const KEY_TRIALS = 5
const NOMINAL_MS = 1000 / 60
const RESULTS_PATH = resolve(HERE, 'RESULTS.md')
const DIFF_PATH = resolve(HERE, 'diff.png')
const ORIGINAL_SHOT_PATH = resolve(HERE, 'original.png')
const BLOOD_SHOT_PATH = resolve(HERE, 'blood.png')
const GPU_ARGS = ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=metal', '--ignore-gpu-blocklist']
const ORIGINAL_FIELD = 'textarea[aria-label="Message"]'
const BLOOD_FIELD = 'input[placeholder="ask Feego"]'
const FIELD = `${ORIGINAL_FIELD}, ${BLOOD_FIELD}`
const TARGETS = { original: '.canvas', blood: '#surface' }

const wait = ms => new Promise(r => setTimeout(r, ms))
const one = x => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10)
const two = x => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100)

function freePort() {
  return new Promise((res, rej) => {
    const s = net.createServer()
    s.on('error', rej)
    s.listen(0, '127.0.0.1', () => {
      const port = s.address().port
      s.close(() => res(port))
    })
  })
}

async function waitHttp(url, timeoutMs = 8000) {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    try {
      const r = await fetch(url)
      if (r.ok) return
    } catch {}
    await wait(50)
  }
  throw new Error(`Not reachable: ${url}`)
}

async function blockIframes(page) {
  await page.route('**/*', route => {
    const frame = route.request().frame()
    if (frame && frame !== page.mainFrame()) return route.abort()
    return route.continue()
  })
}

async function newContext(browser) {
  return browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: DPR })
}

async function settle(page, ms = 3000) {
  await page.waitForLoadState('networkidle').catch(() => {})
  await wait(ms)
}

function launchChromium() {
  return chromium.launch({ headless: true, args: GPU_ARGS })
}

function launchWebkit() {
  return webkit.launch({ headless: true })
}

async function measureBytes(browser, url) {
  const ctx = await newContext(browser)
  const page = await ctx.newPage()
  const got = []
  page.on('response', res => {
    const req = res.request()
    if (req.frame() !== page.mainFrame()) return
    if (!/^https?:/.test(res.url())) return
    got.push(
      res
        .body()
        .then(body => ({ body }))
        .catch(() => null)
    )
  })
  try {
    await blockIframes(page)
    await page.goto(url)
    await settle(page, 1000)
    const bodies = (await Promise.all(got)).filter(Boolean).map(x => x.body)
    const raw = bodies.reduce((n, b) => n + b.length, 0)
    const gzip = bodies.reduce((n, b) => n + zlib.gzipSync(b, { level: 6 }).length, 0)
    return { raw, gzip }
  } finally {
    await ctx.close()
  }
}

function paintProbe() {
  const probe = { at: null, end: null }
  window.__paintProbe = probe
  const visibleField = () => {
    const el = document.querySelector('textarea[aria-label="Message"], input[placeholder="ask Feego"], textarea[placeholder="ask Feego"]')
    if (!el) return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  }
  const tick = () => {
    if (probe.end != null) return
    if (probe.at == null) {
      if (!visibleField()) {
        requestAnimationFrame(tick)
        return
      }
      probe.at = performance.now()
      requestAnimationFrame(() =>
        requestAnimationFrame(now => {
          probe.end = now
        })
      )
      return
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

async function measureLoad(browser, url) {
  const times = []
  for (let i = 0; i < LOAD_RUNS; i++) {
    const ctx = await newContext(browser)
    const page = await ctx.newPage()
    try {
      await blockIframes(page)
      await page.addInitScript(paintProbe)
      const t0 = performance.now()
      await page.goto(url, { waitUntil: 'commit' })
      let ms = null
      while (performance.now() - t0 < 8000) {
        const v = await page.evaluate(() => window.__paintProbe?.end ?? null).catch(() => null)
        if (typeof v === 'number') {
          ms = v
          break
        }
        await wait(20)
      }
      times.push(ms)
    } finally {
      await ctx.close()
    }
  }
  const ok = times.filter(x => typeof x === 'number' && Number.isFinite(x))
  if (ok.length !== LOAD_RUNS) return { ms: null, reason: `${LOAD_RUNS - ok.length} of ${LOAD_RUNS} cold loads timed out` }
  ok.sort((a, b) => a - b)
  const mid = ok.length >> 1
  const median = ok.length % 2 ? ok[mid] : (ok[mid - 1] + ok[mid]) / 2
  return { ms: median }
}

async function measureMemory(browser, url, isBlood) {
  const ctx = await newContext(browser)
  const page = await ctx.newPage()
  try {
    await blockIframes(page)
    await page.goto(url)
    await settle(page, 2500)
    const cdp = await ctx.newCDPSession(page)
    await cdp.send('HeapProfiler.enable')
    await cdp.send('HeapProfiler.collectGarbage')
    await cdp.send('HeapProfiler.collectGarbage')
    const heap = await cdp.send('Runtime.getHeapUsage')
    const wasm = isBlood ? await page.evaluate(() => globalThis.blood?.e?.memory?.buffer?.byteLength || 0) : 0
    return (heap.usedSize + wasm) / 1048576
  } finally {
    await ctx.close()
  }
}

async function measureIdleCpu(pw, url) {
  const browser = await launchChromium()
  try {
    const bcdp = await browser.newBrowserCDPSession()
    const ctx = await newContext(browser)
    const page = await ctx.newPage()
    await blockIframes(page)
    await page.goto(url)
    await settle(page, 3000)
    const totalCpu = async () => {
      const info = await bcdp.send('SystemInfo.getProcessInfo')
      return info.processInfo.reduce((n, p) => n + (p.cpuTime || 0), 0)
    }
    const c0 = await totalCpu()
    const t0 = performance.now()
    await wait(5000)
    const seconds = (performance.now() - t0) / 1000
    const c1 = await totalCpu()
    const percent = ((c1 - c0) / seconds) * 100
    await ctx.close()
    return percent
  } finally {
    await browser.close()
  }
}

async function measureFrames(browser, url, targetSel) {
  const out = {}
  for (const gesture of ['pan', 'zoom']) {
    const ctx = await newContext(browser)
    const page = await ctx.newPage()
    try {
      await blockIframes(page)
      await page.goto(url)
      await settle(page, 3000)
      const intervals = await page.evaluate(
        ({ sel, gesture }) =>
          new Promise(done => {
            const x = innerWidth * 0.75
            const y = innerHeight * 0.88 - 60
            const el = document.querySelector(sel) || document.elementFromPoint(x, y)
            const list = []
            let last = performance.now()
            let i = 0
            const start = last
            const tick = t => {
              list.push(t - last)
              last = t
              const o =
                gesture === 'zoom'
                  ? { ctrlKey: true, deltaY: i % 60 < 30 ? 4 : -4 }
                  : { deltaX: i % 60 < 30 ? 6 : -6, deltaY: i % 60 < 30 ? 4 : -4 }
              el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: x, clientY: y, deltaMode: 0, ...o }))
              i++
              if (t - start < 3000) requestAnimationFrame(tick)
              else done(list)
            }
            requestAnimationFrame(tick)
          }),
        { sel: targetSel, gesture }
      )
      const body = intervals.slice(5)
      const sorted = [...body].sort((a, b) => a - b)
      const p50 = sorted[Math.floor(sorted.length * 0.5)]
      const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]
      const dropped = body.reduce((n, dt) => n + Math.max(0, Math.round(dt / NOMINAL_MS) - 1), 0)
      out[gesture] = { p50, p95, dropped, frames: intervals.length }
    } finally {
      await ctx.close()
    }
  }
  return out
}

function regionDiff(A, B, region) {
  const ch = A.info.channels
  const w = A.info.width
  const h = A.info.height
  const sx = w / VIEWPORT.width
  const sy = h / VIEWPORT.height
  const x0 = Math.max(0, Math.round(region.x0 * sx))
  const x1 = Math.min(w, Math.round(region.x1 * sx))
  const y0 = Math.max(0, Math.round(region.y0 * sy))
  const y1 = Math.min(h, Math.round(region.y1 * sy))
  let n = 0
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * ch
      if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 12) n++
    }
  }
  return n
}

async function measureKey(browser, url, isOriginal) {
  const ctx = await newContext(browser)
  const page = await ctx.newPage()
  try {
    await blockIframes(page)
    await page.addInitScript(() => {
      window.__keyTimes = []
      addEventListener(
        'keydown',
        e => {
          window.__keyTimes.push({ key: e.key, t: performance.timeOrigin + performance.now() })
        },
        true
      )
    })
    await page.goto(url)
    await settle(page, 2500)
    const sel = isOriginal ? ORIGINAL_FIELD : BLOOD_FIELD
    const field = page.locator(sel)
    await field.fill('')
    await wait(500)
    const box = await field.boundingBox()
    if (!box) throw new Error(`No chat field box for ${url}`)
    const region = { x0: box.x - 10, x1: box.x + box.width + 60, y0: box.y - 10, y1: box.y + box.height + 10 }
    const cdp = await ctx.newCDPSession(page)
    const frames = []
    cdp.on('Page.screencastFrame', ev => {
      frames.push({ data: ev.data, ts: ev.metadata.timestamp * 1000 })
      cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => {})
    })
    await cdp.send('Page.startScreencast', { format: 'png', maxWidth: VIEWPORT.width, maxHeight: VIEWPORT.height, everyNthFrame: 1 })
    for (let k = 0; k < 100 && frames.length === 0; k++) await wait(20)
    await wait(300)
    const trials = []
    for (let i = 0; i < KEY_TRIALS; i++) {
      const keyCount = await page.evaluate(() => window.__keyTimes.length)
      await page.keyboard.press('a')
      let keyT = null
      for (let k = 0; k < 50; k++) {
        const arr = await page.evaluate(() => window.__keyTimes)
        if (arr.length > keyCount) {
          keyT = arr.at(-1).t
          break
        }
        await wait(10)
      }
      let found = null
      if (keyT != null) {
        const base = frames.filter(f => f.ts <= keyT).at(-1)
        if (base) {
          const baseRaw = await sharp(Buffer.from(base.data, 'base64'))
            .raw()
            .toBuffer({ resolveWithObject: true })
          const deadline = Date.now() + 1500
          while (Date.now() < deadline && !found) {
            for (const f of frames) {
              if (f.ts <= keyT) continue
              const B = await sharp(Buffer.from(f.data, 'base64'))
                .raw()
                .toBuffer({ resolveWithObject: true })
              if (B.info.width !== baseRaw.info.width || B.info.height !== baseRaw.info.height) continue
              const n = regionDiff(baseRaw, B, region)
              if (n > 40) {
                found = { latency: f.ts - keyT, pixels: n }
                break
              }
            }
            if (!found) await wait(10)
          }
        }
      }
      trials.push(found)
      await field.fill('')
      await wait(700)
    }
    await cdp.send('Page.stopScreencast').catch(() => {})
    await field.fill('').catch(() => {})
    await field.blur().catch(() => {})
    await wait(200)
    const ok = trials.filter(Boolean).map(x => x.latency)
    if (ok.length < KEY_TRIALS) return { ms: null, reason: `${KEY_TRIALS - ok.length} of ${KEY_TRIALS} key trials produced no changed frame` }
    ok.sort((a, b) => a - b)
    return { ms: ok[ok.length >> 1] }
  } finally {
    await ctx.close()
  }
}

async function clearFields(page) {
  for (const sel of [ORIGINAL_FIELD, BLOOD_FIELD]) {
    const loc = page.locator(sel)
    if ((await loc.count()) === 0) continue
    await loc.first().fill('').catch(() => {})
    await loc.first().blur().catch(() => {})
  }
}

async function measureShots(startUrl) {
  const browser = await launchChromium()
  try {
    const shot = async url => {
      const ctx = await newContext(browser)
      const page = await ctx.newPage()
      try {
        await page.goto(url)
        await settle(page, 3000)
        await clearFields(page)
        await wait(400)
        return await page.screenshot({ type: 'png' })
      } finally {
        await ctx.close()
      }
    }
    const origShot = await shot(ORIGINAL_URL)
    const bloodShot = await shot(startUrl)
    const A = await sharp(origShot).raw().toBuffer({ resolveWithObject: true })
    const B = await sharp(bloodShot).raw().toBuffer({ resolveWithObject: true })
    if (A.info.width !== B.info.width || A.info.height !== B.info.height) throw new Error('Screenshot sizes differ')
    const { width, height, channels } = A.info
    const diff = Buffer.alloc(width * height * 3)
    let count = 0
    for (let p = 0, q = 0; p < A.data.length; p += channels, q += 3) {
      const dr = Math.abs(A.data[p] - B.data[p])
      const dg = Math.abs(A.data[p + 1] - B.data[p + 1])
      const db = Math.abs(A.data[p + 2] - B.data[p + 2])
      if (dr + dg + db > 12) {
        count++
        diff[q] = 255
        diff[q + 1] = 40
        diff[q + 2] = 0
      } else {
        const gray = Math.round((A.data[p] * 0.299 + A.data[p + 1] * 0.587 + A.data[p + 2] * 0.114) * 0.22)
        diff[q] = gray
        diff[q + 1] = gray
        diff[q + 2] = gray
      }
    }
    await sharp(diff, { raw: { width, height, channels: 3 } })
      .png()
      .toFile(DIFF_PATH)
    writeFileSync(ORIGINAL_SHOT_PATH, origShot)
    writeFileSync(BLOOD_SHOT_PATH, bloodShot)
    return { percent: (count / (width * height)) * 100, width, height }
  } finally {
    await browser.close()
  }
}

async function run() {
  await waitHttp(ORIGINAL_URL, 4000)
  const build = spawnSync('sh', ['feega/build.sh'], { cwd: ROOT, encoding: 'utf8' })
  if (build.status !== 0) {
    process.stderr.write(build.stdout || '')
    process.stderr.write(build.stderr || '')
    throw new Error('Blood build failed')
  }
  const port = await freePort()
  const server = spawn(process.execPath, ['feega/web/serve.mjs', 'feega/build/web/dist', String(port)], { cwd: ROOT, stdio: 'ignore' })
  const startUrl = `http://127.0.0.1:${port}`
  try {
    await waitHttp(startUrl)
    const bytes = {}
    {
      const b = await launchChromium()
      try {
        bytes.original = await measureBytes(b, ORIGINAL_URL)
        bytes.blood = await measureBytes(b, startUrl)
      } finally {
        await b.close()
      }
    }
    const shots = await measureShots(startUrl)
    const memory = {}
    {
      const b = await launchChromium()
      try {
        memory.original = await measureMemory(b, ORIGINAL_URL, false)
        memory.blood = await measureMemory(b, startUrl, true)
      } finally {
        await b.close()
      }
    }
    const key = {}
    {
      const b = await launchChromium()
      try {
        key.original = await measureKey(b, ORIGINAL_URL, true)
        key.blood = await measureKey(b, startUrl, false)
      } finally {
        await b.close()
      }
    }
    const idle = {
      original: await measureIdleCpu(chromium, ORIGINAL_URL),
      blood: await measureIdleCpu(chromium, startUrl),
    }
    const frames = {}
    for (const [name, launcher] of [
      ['chromium', launchChromium],
      ['webkit', launchWebkit],
    ]) {
      const b = await launcher()
      try {
        frames[name] = {
          original: await measureFrames(b, ORIGINAL_URL, TARGETS.original),
          blood: await measureFrames(b, startUrl, TARGETS.blood),
        }
      } finally {
        await b.close()
      }
    }
    const load = {}
    for (const [name, launcher] of [
      ['chromium', launchChromium],
      ['webkit', launchWebkit],
    ]) {
      const b = await launcher()
      try {
        load[name] = {
          original: await measureLoad(b, ORIGINAL_URL),
          blood: await measureLoad(b, startUrl),
        }
      } finally {
        await b.close()
      }
    }
    const row = writeResults({ bytes, shots, memory, key, idle, frames, load })
    console.log('Wrote', RESULTS_PATH)
    console.log(row)
  } finally {
    server.kill('SIGTERM')
    await Promise.race([new Promise(r => server.on('exit', r)), wait(1500)])
    if (server.exitCode === null) server.kill('SIGKILL')
  }
}

function pct(p) {
  if (!p) return 'not measured'
  return `${one(p.p50) === null ? 'not measured' : one(p.p50)}/${one(p.p95) === null ? 'not measured' : one(p.p95)}/${p.dropped}`
}

function show(v, digits) {
  if (v == null || !Number.isFinite(v)) return 'not measured'
  return digits === 0 ? String(v) : v.toFixed(digits)
}

function pairCell(o, b, digits) {
  return `O ${show(one(o), digits === 2 ? 2 : 1)}; B ${show(one(b), digits === 2 ? 2 : 1)}`
}

function tripleCell(o, b) {
  return `O ${pct(o)}; B ${pct(b)}`
}

function formatResults(data) {
  const v = {
    rawO: one(data.bytes.original.raw / 1024),
    rawB: one(data.bytes.blood.raw / 1024),
    gzipO: one(data.bytes.original.gzip / 1024),
    gzipB: one(data.bytes.blood.gzip / 1024),
    loadCO: one(data.load.chromium.original.ms),
    loadCB: one(data.load.chromium.blood.ms),
    loadWO: one(data.load.webkit.original.ms),
    loadWB: one(data.load.webkit.blood.ms),
    memO: two(data.memory.original),
    memB: two(data.memory.blood),
    panCO: data.frames.chromium.original.pan,
    panCB: data.frames.chromium.blood.pan,
    panWO: data.frames.webkit.original.pan,
    panWB: data.frames.webkit.blood.pan,
    zoomCO: data.frames.chromium.original.zoom,
    zoomCB: data.frames.chromium.blood.zoom,
    zoomWO: data.frames.webkit.original.zoom,
    zoomWB: data.frames.webkit.blood.zoom,
    keyO: one(data.key.original.ms),
    keyB: one(data.key.blood.ms),
    idleO: two(data.idle.original),
    idleB: two(data.idle.blood),
    diff: two(data.shots.percent),
  }
  const date = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
  const cells = [
    date,
    `O ${show(v.rawO, 1)}; B ${show(v.rawB, 1)}`,
    `O ${show(v.gzipO, 1)}; B ${show(v.gzipB, 1)}`,
    `O ${show(v.loadCO, 1)}; B ${show(v.loadCB, 1)}`,
    `O ${show(v.loadWO, 1)}; B ${show(v.loadWB, 1)}`,
    `O ${show(v.memO, 2)}; B ${show(v.memB, 2)}`,
    `O ${pct(v.panCO)}; B ${pct(v.panCB)}`,
    `O ${pct(v.panWO)}; B ${pct(v.panWB)}`,
    `O ${pct(v.zoomCO)}; B ${pct(v.zoomCB)}`,
    `O ${pct(v.zoomWO)}; B ${pct(v.zoomWB)}`,
    `O ${show(v.keyO, 1)}; B ${show(v.keyB, 1)}`,
    `O ${show(v.idleO, 2)}; B ${show(v.idleB, 2)}`,
    show(v.diff, 2),
  ]
  const flat = []
  const addPair = (label, o, b) => {
    flat.push({ label: `${label} (Original)`, value: o })
    flat.push({ label: `${label} (Blood)`, value: b })
  }
  const addTriple = (label, o, b) => {
    for (const [side, t] of [
      ['Original', o],
      ['Blood', b],
    ]) {
      const p50 = t ? one(t.p50) : null
      const p95 = t ? one(t.p95) : null
      const drop = t ? t.dropped : null
      flat.push({ label: `${label} p50 (${side})`, value: p50 })
      flat.push({ label: `${label} p95 (${side})`, value: p95 })
      flat.push({ label: `${label} dropped (${side})`, value: drop })
    }
  }
  addPair('bytes raw KB', v.rawO, v.rawB)
  addPair('bytes gzip KB', v.gzipO, v.gzipB)
  addPair('first paint Chromium ms', v.loadCO, v.loadCB)
  addPair('first paint WebKit ms', v.loadWO, v.loadWB)
  addPair('heap+wasm MB', v.memO, v.memB)
  addTriple('pan Chromium', v.panCO, v.panCB)
  addTriple('pan WebKit', v.panWO, v.panWB)
  addTriple('zoom Chromium', v.zoomCO, v.zoomCB)
  addTriple('zoom WebKit', v.zoomWO, v.zoomWB)
  addPair('key→pixels Chromium ms', v.keyO, v.keyB)
  addPair('idle CPU Chromium %', v.idleO, v.idleB)
  flat.push({ label: 'pixels differing %', value: v.diff })
  return { date, cells, flat }
}

function readCellPair(cell) {
  const part = tag => {
    const m = cell.match(new RegExp(`${tag} ([^;]+)`))
    if (!m) return null
    const raw = m[1].trim()
    if (raw === 'not measured') return null
    const num = Number(raw)
    return Number.isFinite(num) ? num : null
  }
  return [part('O'), part('B')]
}

function parseFlat(cells) {
  const out = []
  const addPair = (label, idx) => {
    const [o, b] = readCellPair(cells[idx])
    out.push({ label: `${label} (Original)`, value: o })
    out.push({ label: `${label} (Blood)`, value: b })
  }
  const addTriple = (label, idx) => {
    const cell = cells[idx] || ''
    for (const [side, tag] of [
      ['Original', 'O'],
      ['Blood', 'B'],
    ]) {
      const m = cell.match(new RegExp(`${tag} ([^;]+)`))
      const raw = m ? m[1].trim() : ''
      const parts = raw && raw !== 'not measured' ? raw.split('/').map(Number) : [null, null, null]
      out.push({ label: `${label} p50 (${side})`, value: Number.isFinite(parts[0]) ? parts[0] : null })
      out.push({ label: `${label} p95 (${side})`, value: Number.isFinite(parts[1]) ? parts[1] : null })
      out.push({ label: `${label} dropped (${side})`, value: Number.isFinite(parts[2]) ? parts[2] : null })
    }
  }
  addPair('bytes raw KB', 1)
  addPair('bytes gzip KB', 2)
  addPair('first paint Chromium ms', 3)
  addPair('first paint WebKit ms', 4)
  addPair('heap+wasm MB', 5)
  addTriple('pan Chromium', 6)
  addTriple('pan WebKit', 7)
  addTriple('zoom Chromium', 8)
  addTriple('zoom WebKit', 9)
  addPair('key→pixels Chromium ms', 10)
  addPair('idle CPU Chromium %', 11)
  const diff = cells[12] && cells[12].trim() !== 'not measured' ? Number(cells[12].trim()) : null
  out.push({ label: 'pixels differing %', value: Number.isFinite(diff) ? diff : null })
  return out
}

const HEADER = `# Blood bench

**The Blood UI has far fewer features than the original: it draws one screen (rail, chat with a fixed demo reply, one stage device) and has no properties, layers, flows, boards, comments, home, settings, import, real agent or real engine work. Blood numbers are not a fair total against the original and no number here should be read as one.**

Same method for both, run by \`node bench/run.mjs\`. Original: the engine UI at http://127.0.0.1:4791. Blood: feega/build/web/dist served by feega/web/serve.mjs on a free port. Viewport 1024x720 at scale 2. Cells show \`O ...; B ...\` (original; Blood). One dated row per run is appended; older rows are never overwritten.

## What each number does not measure

- **Bytes raw / gzip KB** — UI files only: responses requested by the main frame with iframe requests blocked. Raw is body bytes as served, without HTTP headers, TLS or wire framing. Gzip is zlib level 6 of each body, not what the server negotiates or sends. Excludes cache memory, iframe page, and runtime work; the original's bundle contains all its features, Blood's one screen.
- **First paint ms** — median of 10 cold loads in fresh contexts with iframe requests blocked. An injected \`requestAnimationFrame\` probe records \`performance.now()\` (from navigation start) at the second frame after a visible chat field exists in the DOM; both UIs create that field. Does not measure warm cache, time to interactive, network latency, the user page in the iframe, GPU present time after that frame, real display refresh or input latency. Headless browser overhead is included; the probe is a proxy for paint, not a pixel capture.
- **Heap + wasm MB** — Chromium only, after load and forced GC, iframe blocked. CDP \`Runtime.getHeapUsage\` used JS heap plus Blood's exported wasm linear memory (original loads no wasm, so 0). Does not measure total process RSS, GPU/VRAM, canvas backing stores, shared memory, browser overhead or WebKit memory; JS heap is not a full memory total.
- **Pan / zoom p50/p95/drop ms** — Chromium and WebKit separately; fresh page, iframe blocked; 3 s of synthetic \`WheelEvent\`s on the UI canvas (pan: deltaX ±6 / deltaY ±4, zoom: ctrl+wheel deltaY ±4, alternating every 30 frames); p50/p95 of rAF intervals after 5 warm-up frames; dropped = sum of \`max(0, round(interval / 16.667 ms) - 1)\` (missed 60 Hz slots, not actual display refresh). Does not measure real pointer/trackpad latency, GPU shader time in the GPU process, iframe scrolling/content, compositor on a visible display, power or frames outside the rAF path; cross-browser values are not comparable with each other. Synthetic wheel events are scripted, not a hand on a trackpad.
- **Key→pixels Chromium ms** — Chromium only; 5 trials, median; CDP screencast PNG frames; time from the in-page \`keydown\` timestamp to the first screencast frame whose chat-field region differs from the frame before the key; field cleared between trials, key \`a\`. Does not measure WebKit (no CDP screencast API; not measured there), typing throughput, key-up, IME/mobile keyboards, or GPU presentation beyond the composited frame; resolution is limited by screencast frame timing and protocol/compositor latency.
- **Idle CPU Chromium %** — Chromium only; dedicated headless browser with one page, iframe blocked, 3 s settle then 5 s idle; sum of \`cpuTime\` over the browser's processes from CDP \`SystemInfo.getProcessInfo\` divided by elapsed seconds, in % of one core. Includes browser/GPU/utility process overhead. Does not measure WebKit, energy, thermals, display refresh, per-process split, or the cost of hosting the iframe page.
- **Pixels differing %** — full screenshots 1024x720 at 2x (2048x1440), default loaded state with iframes allowed; a pixel differs when \`|ΔR|+|ΔG|+|ΔB| > 12\`. Diff picture: \`bench/diff.png\` (orange/red = differing, dim grey = matching). Includes the two different iframe pages in the stage, missing features, font/anti-aliasing and small layout shifts; does not measure perceptual quality or behaviour, and is not a UI-only comparison because the iframe contents differ.

## Runs

| Date (UTC) | Bytes raw KB | Bytes gzip KB | First paint ms Chromium | First paint ms WebKit | Heap+wasm MB | Pan p50/p95/drop ms Chromium | Pan p50/p95/drop ms WebKit | Zoom p50/p95/drop ms Chromium | Zoom p50/p95/drop ms WebKit | Key→pixels ms Chromium | Idle CPU % Chromium | Pixels differing % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
`

function writeResults(data) {
  const { cells, flat } = formatResults(data)
  const previousText = existsSync(RESULTS_PATH) ? readFileSync(RESULTS_PATH, 'utf8') : null
  let previousRow = null
  if (previousText) {
    const lines = previousText.split('\n')
    const rows = lines.filter(l => /^\| \d{4}-\d{2}-\d{2}T/.test(l))
    if (rows.length) previousRow = rows.at(-1)
  }
  const line = `| ${cells.join(' | ')} |`
  if (previousRow) {
    const prevCells = previousRow
      .split('|')
      .slice(1, -1)
      .map(s => s.trim())
    const prev = parseFlat(prevCells)
    const worse = []
    for (let i = 0; i < flat.length; i++) {
      const cur = flat[i]
      const old = prev[i]
      if (!old || old.label !== cur.label) continue
      if (cur.value == null || old.value == null) continue
      if (cur.value > old.value) worse.push(`${cur.label}: ${old.value} → ${cur.value}`)
    }
    if (worse.length) {
      console.log('Worse than the previous run:')
      for (const w of worse) console.log(`- ${w}`)
    } else {
      console.log('No number got worse than the previous run.')
    }
  }
  if (!previousText) {
    writeFileSync(RESULTS_PATH, `${HEADER}${line}\n`)
  } else {
    const sep = previousText.endsWith('\n') ? '' : '\n'
    appendFileSync(RESULTS_PATH, `${sep}${line}\n`)
  }
  return line
}

await run()
