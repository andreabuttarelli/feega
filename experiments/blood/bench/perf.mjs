import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFileSync, existsSync, cpSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, extname } from 'node:path'

const require = createRequire(join(process.cwd(), 'shot.mjs'))
const pw = require('playwright')
const SRC = join(process.cwd(), 'feega/build/web/dist')
const DIST = join(process.cwd(), 'feega/build/perf-dist')
const ORIGINAL = 'http://127.0.0.1:4791/'
const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? 'true'] }))

function instrument() {
  rmSync(DIST, { recursive: true, force: true })
  cpSync(SRC, DIST, { recursive: true })
  const host = join(DIST, 'host.js')
  let s = readFileSync(host, 'utf8')
  const stepLine = '      frame = ui.step(now, type, mods, a, b)'
  if (!s.includes(stepLine)) throw Error('host.js step line missing')
  s = s.replace(stepLine, '      { const __t0 = performance.now(); frame = ui.step(now, type, mods, a, b); ((globalThis.__perf ??= {}).step ??= []).push(performance.now() - __t0) }')
  const paintFn = '  function paint(frame) {\n    lastInterleaved = !!draw(frame, width, height, scale, { baseInk: ink, overlayInk, showShapes, showLabels })\n  }'
  if (!s.includes(paintFn)) throw Error('host.js paint function missing')
  s = s.replace(paintFn, '  function paint(frame) {\n    const __t0 = performance.now()\n    lastInterleaved = !!draw(frame, width, height, scale, { baseInk: ink, overlayInk, showShapes, showLabels })\n    ;((globalThis.__perf ??= {}).paint ??= []).push(performance.now() - __t0)\n  }')
  const syncLine = '      sync(frame, type === ev.down)'
  if (!s.includes(syncLine)) throw Error('host.js sync line missing')
  s = s.replace(syncLine, '      { const __t0 = performance.now(); sync(frame, type === ev.down); ((globalThis.__perf ??= {}).sync ??= []).push(performance.now() - __t0) }')
  writeFileSync(host, s)
  const ren = join(DIST, 'render.js')
  let r = readFileSync(ren, 'utf8')
  const passOld = "const passApi = await shapePass(device, await (await load(new URL('ui.wgsl', import.meta.url))).text(), target)"
  if (!r.includes(passOld)) throw Error('render.js passApi missing')
  r = r.replace(passOld, `const __pass = await shapePass(device, await (await load(new URL('ui.wgsl', import.meta.url))).text(), target)
      const passApi = {
        prepare: (...a) => { const t = performance.now(); try { return __pass.prepare(...a) } finally { ((globalThis.__perf ??= {}).prepare ??= []).push(performance.now() - t) } },
        encodeLayers: (...a) => { const t = performance.now(); try { return __pass.encodeLayers(...a) } finally { ((globalThis.__perf ??= {}).encode ??= []).push(performance.now() - t) } },
        submitLayers: (...a) => { const t = performance.now(); try { return __pass.submitLayers(...a) } finally { ((globalThis.__perf ??= {}).submit ??= []).push(performance.now() - t) } },
        destroy: () => __pass.destroy(),
      }`)
  const labStart = r.indexOf('export function labels(')
  const labEnd = r.indexOf('export function readRuns(')
  if (labStart < 0 || labEnd < 0) throw Error('render.js labels missing')
  const labBlock = r.slice(labStart, labEnd)
  const labInner = labBlock.replace('export function labels(', 'function labelsInner(')
  const labWrap = `export function labels(...a) { const t = performance.now(); try { return labelsInner(...a) } finally { ((globalThis.__perf ??= {})['labels_' + (a[5] ?? 'all')] ??= []).push(performance.now() - t) } }\n`
  r = r.slice(0, labStart) + labInner + labWrap + r.slice(labEnd)
  const rangeOld = `          const submitRange = (lo, hi) => {
            if (submitted) {
              ctxGpu.configure(configOf)
              view = ctxGpu.getCurrentTexture().createView({ format: target })
            }
            submitted = true
            passApi.submitLayers(view, [{ ...layer, loBand: lo, hiBand: hi }])
            if ((canvas.width ?? 1) > 0 && (canvas.height ?? 1) > 0) {
              inkCtx.save()
              try {
                inkCtx.setTransform(1, 0, 0, 1, 0, 0)
                reset2dPaintState(inkCtx)
                inkCtx.drawImage(canvas, 0, 0)
              } finally {
                inkCtx.restore()
              }
            }
          }`
  if (!r.includes(rangeOld)) throw Error('render.js submitRange missing')
  const rangeNew = `          const submitRange = (lo, hi) => {
            const __r0 = performance.now()
            let __g0 = 0, __d0 = 0, __s0 = 0
            if (submitted) {
              __g0 = performance.now()
              ctxGpu.configure(configOf)
              view = ctxGpu.getCurrentTexture().createView({ format: target })
              ;((globalThis.__perf ??= {}).gpuView ??= []).push(performance.now() - __g0)
            }
            submitted = true
            __s0 = performance.now()
            passApi.submitLayers(view, [{ ...layer, loBand: lo, hiBand: hi }])
            ;((globalThis.__perf ??= {}).gpuSubmit ??= []).push(performance.now() - __s0)
            if ((canvas.width ?? 1) > 0 && (canvas.height ?? 1) > 0) {
              inkCtx.save()
              try {
                inkCtx.setTransform(1, 0, 0, 1, 0, 0)
                reset2dPaintState(inkCtx)
                __d0 = performance.now()
                inkCtx.drawImage(canvas, 0, 0)
                ;((globalThis.__perf ??= {}).drawImage ??= []).push(performance.now() - __d0)
              } finally {
                inkCtx.restore()
              }
            }
            ;((globalThis.__perf ??= {}).range ??= []).push(performance.now() - __r0)
          }`
  r = r.replace(rangeOld, rangeNew)
  const bandOld = 'function paintRunBand(ink, list, scale) {'
  if (!r.includes(bandOld)) throw Error('render.js paintRunBand missing')
  r = r.replace(bandOld, 'function paintRunBandInner(ink, list, scale) {')
  r = r.replace('function paintRunBandInner(ink, list, scale) {', 'function paintRunBand(...a) { const t = performance.now(); try { return paintRunBandInner(...a) } finally { ((globalThis.__perf ??= {}).paintRunBand ??= []).push(performance.now() - t) } }\nfunction paintRunBandInner(ink, list, scale) {')
  writeFileSync(ren, r)
  const emb = join(DIST, 'embeds.js')
  let e = readFileSync(emb, 'utf8')
  e = e.replace(/dots\.style\.cssText = (`[^`]*`); continue \}/, (m, rhs) => `{ const __t = performance.now(); dots.style.cssText = ${rhs}; ((globalThis.__perf ??= {}).placeDots ??= []).push(performance.now() - __t) } continue }`)
  const wrapOld = `    e.w.style.width = r - l + 'px'; e.w.style.height = b - t + 'px'; e.w.style.transform = \`translate(\${l}px,\${t}px)\``
  if (!e.includes(wrapOld)) throw Error('embeds.js wrap line missing')
  e = e.replace(wrapOld, `    { const __t = performance.now(); e.w.style.width = r - l + 'px'; e.w.style.height = b - t + 'px'; e.w.style.transform = \`translate(\${l}px,\${t}px)\`; ((globalThis.__perf ??= {}).placeWrap ??= []).push(performance.now() - __t) }`)
  const fsOld = `    if (e.h !== ph / z) { e.f.style.width = W[s.slotId] + 'px'; e.f.style.height = ph / z + 'px'; e.h = ph / z }`
  if (!e.includes(fsOld)) throw Error('embeds.js frame size line missing')
  e = e.replace(fsOld, `    if (e.h !== ph / z) { const __t = performance.now(); e.f.style.width = W[s.slotId] + 'px'; e.f.style.height = ph / z + 'px'; e.h = ph / z; ((globalThis.__perf ??= {}).placeFrameSize ??= []).push(performance.now() - __t) }`)
  const ftOld = `    e.f.style.transform = \`translate(\${x - l}px,\${y - t}px) scale(\${z})\``
  if (!e.includes(ftOld)) throw Error('embeds.js frame transform line missing')
  e = e.replace(ftOld, `    { const __t = performance.now(); e.f.style.transform = \`translate(\${x - l}px,\${y - t}px) scale(\${z})\`; ((globalThis.__perf ??= {}).placeFrameTransform ??= []).push(performance.now() - __t) }`)
  e = e + `\n;globalThis.__embedPerfWrap = true\n;(() => { const inner = globalThis.placeSurfaces; globalThis.placeSurfaces = list => { const t0 = performance.now(); inner(list); ((globalThis.__perf ??= {}).place ??= []).push(performance.now() - t0) } })()\n`
  writeFileSync(emb, e)
}

const T = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.wgsl': 'text/plain' }
instrument()
const srv = createServer((q, r) => {
  const n = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html'
  const p = join(DIST, n)
  if (!existsSync(p)) { r.writeHead(404).end(); return }
  r.writeHead(200, { 'content-type': T[extname(n)] ?? 'text/plain', 'cache-control': 'no-store' })
  r.end(readFileSync(p))
})
await new Promise(d => srv.listen(0, '127.0.0.1', d))
const bloodURL = `http://127.0.0.1:${srv.address().port}/`

const browsers = {
  webkit: () => pw.webkit.launch({ headless: true }),
  chromium: () => pw.chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=metal', '--ignore-gpu-blocklist'] }),
}
const names = args.only ? args.only.split(',') : ['webkit', 'chromium']
const sizes = [[1024, 720], [1920, 1080]]
const all = []

async function runOne(browser, { browserName, target, width, height, kind, force2d }) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  const warns = []
  page.on('console', m => { if (/Canvas 2D/i.test(m.text())) warns.push(m.text()) })
  if (force2d) await page.addInitScript(() => { try { Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined, configurable: true }) } catch {} })
  const url = target === 'blood' ? bloodURL : ORIGINAL
  await page.goto(url)
  if (target === 'blood') await page.waitForFunction(() => globalThis.lastF && document.querySelector('.page iframe')?.contentDocument?.body)
  else await page.waitForSelector('.canvas')
  await page.waitForTimeout(1200)
  const renderer = await page.evaluate(() => {
    const back = document.getElementById('back')
    if (!back) return 'original'
    try { return back.getContext('2d') ? 'Canvas 2D' : 'WebGPU' } catch { return 'WebGPU' }
  })
  const x = Math.round(width * 0.75), y = Math.round(height * 0.88 - 60)
  const res = await page.evaluate(async ({ kind, x, y, ms, blood }) => {
    const perf = globalThis.__perf ?? (globalThis.__perf = {})
    for (const k of Object.keys(perf)) perf[k].length = 0
    const target = blood ? document.getElementById('surface') : document.querySelector('.canvas')
    const frames = []
    let last, start, count = 0
    await new Promise(done => {
      const step = t => {
        if (start === undefined) { start = t; last = t }
        frames.push(t - last); last = t
        const i = count++
        const o = kind === 'pan'
          ? { deltaX: i % 60 < 30 ? 6 : -6, deltaY: i % 60 < 30 ? 4 : -4 }
          : { ctrlKey: true, deltaY: i % 60 < 30 ? 4 : -4 }
        target.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: x, clientY: y, deltaMode: 0, ...o }))
        if (t - start < ms) requestAnimationFrame(step); else done()
      }
      requestAnimationFrame(step)
    })
    const pct = (s, p) => s[Math.min(s.length - 1, Math.max(0, Math.floor(s.length * p)))]
    const stats = arr => {
      if (!arr || !arr.length) return null
      const s = [...arr].sort((a, b) => a - b), sum = s.reduce((a, b) => a + b, 0)
      return { n: s.length, sum: +sum.toFixed(1), mean: +(sum / s.length).toFixed(3), p50: +pct(s, 0.5).toFixed(3), p95: +pct(s, 0.95).toFixed(3) }
    }
    const dt = frames.slice(2)
    const sorted = [...dt].sort((a, b) => a - b)
    const dropped = dt.reduce((d, v) => d + Math.max(0, Math.round(v / 16.667) - 1), 0)
    return {
      frames: dt.length,
      dt: { p50: +pct(sorted, 0.5).toFixed(2), p95: +pct(sorted, 0.95).toFixed(2), mean: +(dt.reduce((a, b) => a + b, 0) / dt.length).toFixed(2) },
      dropped,
      slow: dt.filter(v => v > 25).length,
      step: stats(perf.step), paint: stats(perf.paint), place: stats(perf.place), sync: stats(perf.sync),
      placeDots: stats(perf.placeDots), placeWrap: stats(perf.placeWrap), placeFrameSize: stats(perf.placeFrameSize), placeFrameTransform: stats(perf.placeFrameTransform),
      prepare: stats(perf.prepare), encode: stats(perf.encode), submit: stats(perf.submit),
      labelsBase: stats(perf.labels_base), labelsOverlay: stats(perf.labels_overlay), labelsAll: stats(perf.labels_all),
      range: stats(perf.range), gpuView: stats(perf.gpuView), drawImage: stats(perf.drawImage), paintRunBand: stats(perf.paintRunBand),
      dispatched: count,
    }
  }, { kind, x, y, ms: 3000, blood: target === 'blood' })
  await ctx.close()
  return { browser: browserName, target: force2d ? 'blood-2d' : target, renderer: force2d ? 'Canvas 2D (forced)' : renderer, warns: warns.length, viewport: `${width}x${height}@2`, kind, ...res }
}

for (const name of names) {
  const browser = await browsers[name]()
  for (const [w, h] of sizes) {
    for (const kind of ['pan', 'zoom']) {
      const r = await runOne(browser, { browserName: name, target: 'blood', width: w, height: h, kind })
      all.push(r); console.log(JSON.stringify(r))

    }
  }
  if (args['orig'] !== 'false') {
    for (const [w, h] of sizes) {
      for (const kind of ['pan', 'zoom']) {
        const r = await runOne(browser, { browserName: name, target: 'original', width: w, height: h, kind })
        all.push(r); console.log(JSON.stringify(r))
      }
    }
  }
  if (name === 'webkit' && args['fallback'] !== 'false') {
    for (const [w, h] of sizes) {
      for (const kind of ['pan', 'zoom']) {
        const r = await runOne(browser, { browserName: name, target: 'blood', width: w, height: h, kind, force2d: true })
        all.push(r); console.log(JSON.stringify(r))
      }
    }
  }
  await browser.close()
}
srv.close()
if (args.out) writeFileSync(args.out, JSON.stringify(all, null, 1))
