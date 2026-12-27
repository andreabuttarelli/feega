import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { join, extname } from 'node:path'

const require = createRequire(join(process.cwd(), 'shot.mjs'))
const pw = require('playwright')
const dir = join(process.cwd(), 'feega/build/web/dist')
const T = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.wgsl': 'text/plain' }
const srv = createServer((q, r) => {
  const n = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html'
  const p = join(dir, n)
  if (!existsSync(p)) { r.writeHead(404).end(); return }
  r.writeHead(200, { 'content-type': T[extname(n)] ?? 'text/plain', 'cache-control': 'no-store' })
  r.end(readFileSync(p))
})
await new Promise(d => srv.listen(0, '127.0.0.1', d))
const url = `http://127.0.0.1:${srv.address().port}/`

const HELPERS = () => {
  const surf = id => (globalThis.lastF?.surfaces ?? []).find(s => s.slotId === id)
  const zoom = () => { const s = surf(0); return s ? { x: s.rect[0], y: s.rect[1], w: s.rect[2], h: s.rect[3] } : null }
  const stageRect = () => { const s = surf(100); return s ? { x: s.clip[0], y: s.clip[1], w: s.clip[2], h: s.clip[3] } : null }
  const dockRect = () => {
    const st = stageRect(); if (!st) return null
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity
    for (const c of globalThis.lastF?.controls ?? []) {
      if (c.role !== 7 || !c.rect) continue
      const [cx, cy, cw, ch] = c.rect
      if (cx < st.x || cx + cw > st.x + st.w || cy < st.y || cy + ch > st.y + st.h || cy < st.y + st.h - 100) continue
      l = Math.min(l, cx); t = Math.min(t, cy); r = Math.max(r, cx + cw); b = Math.max(b, cy + ch)
    }
    return l < r ? { x: l - 6, y: t - 6, w: r - l + 12, h: b - t + 12 } : null
  }
  const frame = () => [...document.querySelectorAll('.page')].map(w => w.querySelector('iframe')).find(f => {
    const r = f.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(f).visibility !== 'hidden'
  })
  const pagePoint = () => {
    const st = stageRect(), f = frame(); if (!st || !f) return null
    const r = f.getBoundingClientRect()
    const l = Math.max(st.x, r.left, st.x + 8), rr = Math.min(st.x + st.w, r.right, st.x + st.w - 8)
    const t = Math.max(st.y, r.top, st.y + 8), bb = Math.min(st.y + st.h, r.bottom, st.y + st.h - 8)
    const d = dockRect()
    let y = t + (bb - t) * 0.35
    if (d && y >= d.y && y <= d.y + d.h) y = Math.max(t + 4, d.y - 12)
    return { x: (l + rr) / 2, y, frame: f, rect: r }
  }
  const wheelOn = (doc, x, y, opts) => {
    const win = doc.defaultView
    const el = doc.elementFromPoint(x, y) || doc.body || doc.documentElement
    const ev = new win.WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: x, clientY: y, deltaY: -10, ...opts })
    el.dispatchEvent(ev)
    return { prevented: ev.defaultPrevented }
  }
  const wheelFrame = opts => {
    const p = pagePoint(); if (!p) return null
    const win = p.frame.contentWindow, doc = p.frame.contentDocument
    const x = (p.x - p.rect.left) * win.innerWidth / p.rect.width
    const y = (p.y - p.rect.top) * win.innerHeight / p.rect.height
    return { ...wheelOn(doc, x, y, opts), x: p.x, y: p.y }
  }
  const wheelAt = (x, y, opts) => wheelOn(document, x, y, opts)
  const wheelCenter = opts => {
    const st = stageRect(), d = dockRect()
    const x = st.x + st.w / 2
    const y = st.y + st.h * 0.35
    return { ...wheelAt(x, y, opts), x, y }
  }
  const gesture = (doc, type, scale, x, y) => {
    const win = doc.defaultView
    const ev = new win.Event(type, { bubbles: true, cancelable: true })
    ev.scale = scale; ev.clientX = x; ev.clientY = y
    const el = doc.elementFromPoint(x, y) || doc.body || doc.documentElement
    el.dispatchEvent(ev)
    return { prevented: ev.defaultPrevented }
  }
  const gestureFrame = (type, scale) => {
    const p = pagePoint(); if (!p) return null
    const win = p.frame.contentWindow, doc = p.frame.contentDocument
    const x = (p.x - p.rect.left) * win.innerWidth / p.rect.width
    const y = (p.y - p.rect.top) * win.innerHeight / p.rect.height
    return { ...gesture(doc, type, scale, x, y), x: p.x, y: p.y }
  }
  const key = (doc, opts, target) => {
    const win = doc.defaultView
    const ev = new win.KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...opts })
    ;(target || doc.body || doc.documentElement).dispatchEvent(ev)
    return { prevented: ev.defaultPrevented }
  }
  const pointers = (doc, steps) => {
    const win = doc.defaultView
    const target = doc.body || doc.documentElement
    const out = []
    for (const [type, id, x, y] of steps) {
      const ev = new win.PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1 })
      target.dispatchEvent(ev)
      out.push(ev.defaultPrevented)
    }
    return out
  }
  const pinchFrame = steps => {
    const out = []
    for (const [type, id, x, y] of steps) {
      const f = frame(); if (!f) return out
      const r = f.getBoundingClientRect(), win = f.contentWindow, doc = f.contentDocument
      const lx = (x - r.left) * win.innerWidth / r.width, ly = (y - r.top) * win.innerHeight / r.height
      const ev = new win.PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: lx, clientY: ly, buttons: type === 'pointerup' ? 0 : 1 })
      ;(doc.body || doc.documentElement).dispatchEvent(ev)
      out.push(ev.defaultPrevented)
    }
    return out
  }
  const center = () => { const st = stageRect(); return { x: st.x + st.w / 2, y: st.y + st.h * 0.35 } }
  globalThis.__chk = { surf, zoom, stageRect, dockRect, frame, pagePoint, wheelOn, wheelFrame, wheelAt, wheelCenter, gesture, gestureFrame, key, pointers, pinchFrame, center }
}

const near = (a, b, eps) => Math.abs(a - b) <= eps
const results = []
const check = (browser, name, ok, detail) => { results.push({ browser, name, ok: !!ok, detail }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${browser} ${name}${detail ? ' — ' + detail : ''}`) }

async function openPage(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 720 }, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  page.on('pageerror', e => console.log('pageerror', browser.name(), String(e).slice(0, 200)))
  await page.goto(url)
  await page.waitForFunction(() => globalThis.lastF && document.querySelector('.page iframe')?.contentDocument?.body)
  await page.waitForTimeout(400)
  await page.evaluate(HELPERS)
  return page
}
const Z = page => page.evaluate(() => __chk.zoom())
const ST = page => page.evaluate(() => __chk.stageRect())
const evalC = (page, fn, arg) => page.evaluate(fn, arg)

const browsers = [
  ['chromium', await pw.chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=metal', '--ignore-gpu-blocklist'] })],
  ['webkit', await pw.webkit.launch({ headless: true })],
]

for (const [bname, browser] of browsers) {
  await browser.name?.(bname)

  {
    const page = await openPage(browser)
    await page.evaluate(HELPERS)
    const dock = await page.evaluate(() => __chk.dockRect())
    const btns = await page.evaluate(() => {
      const st = __chk.stageRect()
      return (lastF.controls ?? []).filter(c => c.role === 7 && c.rect[1] > st.y + st.h - 100 && c.rect[0] >= st.x).sort((a, b) => a.rect[0] - b.rect[0]).slice(0, 4).map(c => ({ x: c.rect[0] + c.rect[2] / 2, y: c.rect[1] + c.rect[3] / 2 }))
    })
    const modes = ['hand', 'edit', 'interact', 'layers']
    for (let i = 0; i < 4; i++) {
      await page.mouse.click(btns[i].x, btns[i].y)
      await page.waitForTimeout(180)
      const before = await Z(page)
      const r = await page.evaluate(() => __chk.wheelFrame({ ctrlKey: true }))
      await page.waitForTimeout(80)
      const after = await Z(page)
      check(bname, `wheel over live page (${modes[i]})`, r && r.prevented && before && after && after.w > before.w + 0.01, r ? `prevented=${r.prevented} w ${before?.w?.toFixed(1)}→${after?.w?.toFixed(1)}` : 'no frame')
      if (after && before) {
        const r2 = await page.evaluate(() => __chk.wheelFrame({ metaKey: true, deltaY: 10 }))
        await page.waitForTimeout(80)
        const after2 = await Z(page)
        check(bname, `cmd+wheel over live page (${modes[i]})`, r2 && r2.prevented && after2 && after2.w < after.w - 0.01, r2 ? `prevented=${r2.prevented} w ${after.w.toFixed(1)}→${after2?.w?.toFixed(1)}` : 'no frame')
      }
    }
    await page.close()
  }

  {
    const page = await openPage(browser)
    await page.evaluate(HELPERS)
    const st = await ST(page)
    const frame = await page.evaluate(() => __chk.surf(0).rect.slice())
    const label = { x: frame[0] + Math.min(60, frame[2] / 3), y: frame[1] - 14 }
    const dock = await page.evaluate(() => __chk.dockRect())
    const input = await page.evaluate(() => { const i = document.querySelector('#access input'); const r = i.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })
    const pts = [
      ['label', label, true],
      ['dock', { x: dock.x + dock.w / 2, y: dock.y + dock.h / 2 }, false],
      ['top bar', { x: st.x + st.w / 2, y: st.y - 18 }, false],
      ['chat', { x: st.x / 2, y: st.y + st.h / 2 }, false],
      ['input field', input, false],
    ]
    for (const [name, p, shouldZoom] of pts) {
      const before = await Z(page)
      const r = await page.evaluate(([x, y]) => __chk.wheelAt(x, y, { ctrlKey: true }), [p.x, p.y])
      await page.waitForTimeout(80)
      const after = await Z(page)
      const changed = before && after && (Math.abs(after.w - before.w) > 0.01 || Math.abs(after.x - before.x) > 0.01 || Math.abs(after.y - before.y) > 0.01)
      check(bname, `wheel over ${name} ${shouldZoom ? 'zooms canvas' : 'does nothing'}`, r.prevented && (shouldZoom ? changed : !changed), `prevented=${r.prevented} changed=${changed}`)
      if (shouldZoom && changed) {
        const inv0 = (p.x - before.x) / before.w, inv1 = (p.x - after.x) / after.w
        check(bname, `zoom over ${name} keeps the pointer point`, near(inv0, inv1, 0.002), `${inv0.toFixed(4)} vs ${inv1.toFixed(4)}`)
        await page.evaluate(([x, y]) => __chk.wheelAt(x, y, { ctrlKey: true, deltaY: 10 }), [p.x, p.y])
        await page.waitForTimeout(80)
      }
    }
    await page.close()
  }

  {
    const page = await openPage(browser)
    await page.evaluate(HELPERS)
    const before = await Z(page)
    const s1 = await page.evaluate(() => __chk.gestureFrame('gesturestart', 1))
    const c1 = await page.evaluate(() => __chk.gestureFrame('gesturechange', 1.2))
    await page.waitForTimeout(80)
    const after = await Z(page)
    const ratio = after.w / before.w
    check(bname, 'WebKit gesture over live page prevents and zooms 1.2x', s1.prevented && c1.prevented && near(ratio, 1.2, 0.03), `prevented=${c1?.prevented} ratio=${ratio.toFixed(3)}`)
    const st = await ST(page)
    const g0 = await page.evaluate(([x, y]) => __chk.gesture(document, 'gesturestart', 1, x, y), [st.x + st.w / 2, st.y + st.h * 0.35])
    const g1 = await page.evaluate(([x, y]) => __chk.gesture(document, 'gesturechange', 1 / 1.2, x, y), [st.x + st.w / 2, st.y + st.h * 0.35])
    await page.waitForTimeout(80)
    const back = await Z(page)
    check(bname, 'gesture over stage zooms canvas back', g0.prevented && g1.prevented && near(back.w, before.w, 0.05), `w ${back.w.toFixed(1)} vs ${before.w.toFixed(1)}`)
    const gx = await page.evaluate(([x, y]) => __chk.gesture(document, 'gesturechange', 1.2, x, y), [st.x / 2, st.y + st.h / 2])
    await page.waitForTimeout(80)
    const outside = await Z(page)
    check(bname, 'gesture over chat prevents and does nothing', gx.prevented && near(outside.w, back.w, 0.01), `prevented=${gx.prevented} w ${back.w.toFixed(1)}→${outside.w.toFixed(1)}`)
    await page.close()
  }

  {
    const page = await openPage(browser)
    await page.evaluate(HELPERS)
    const base = await Z(page)
    const plus = await page.evaluate(() => __chk.key(document, { key: '=', code: 'Equal', metaKey: true }))
    await page.waitForTimeout(80)
    const afterPlus = await Z(page)
    check(bname, 'cmd + prevents and zooms canvas in', plus.prevented && afterPlus.w > base.w + 0.01, `prevented=${plus.prevented} w ${base.w.toFixed(1)}→${afterPlus.w.toFixed(1)}`)
    const minus = await page.evaluate(() => __chk.key(document, { key: '-', code: 'Minus', ctrlKey: true }))
    await page.waitForTimeout(80)
    const afterMinus = await Z(page)
    check(bname, 'ctrl - prevents and zooms canvas out', minus.prevented && afterMinus.w < afterPlus.w - 0.01, `prevented=${minus.prevented} w ${afterPlus.w.toFixed(1)}→${afterMinus.w.toFixed(1)}`)
    await page.evaluate(() => __chk.key(document, { key: '=', code: 'Equal', metaKey: true }))
    await page.waitForTimeout(80)
    const zoomedIn = await Z(page)
    const zero = await page.evaluate(() => __chk.key(document, { key: '0', code: 'Digit0', metaKey: true }))
    await page.waitForTimeout(80)
    const afterZero = await Z(page)
    check(bname, 'cmd 0 prevents and fits canvas', zero.prevented && near(afterZero.w, base.w, 0.05), `prevented=${zero.prevented} w ${zoomedIn.w.toFixed(1)}→${afterZero.w.toFixed(1)} vs ${base.w.toFixed(1)}`)
    const inFrame = await page.evaluate(() => {
      const f = __chk.frame(); return __chk.key(f.contentDocument, { key: '=', code: 'Equal', ctrlKey: true })
    })
    await page.waitForTimeout(80)
    const afterFrame = await Z(page)
    check(bname, 'cmd + inside live page prevents and zooms canvas', inFrame.prevented && afterFrame.w > afterZero.w + 0.01, `prevented=${inFrame.prevented} w ${afterZero.w.toFixed(1)}→${afterFrame.w.toFixed(1)}`)
    await page.evaluate(() => { const i = document.querySelector('#access input'); i.focus() })
    const inInput = await page.evaluate(() => __chk.key(document, { key: '=', code: 'Equal', metaKey: true }, document.querySelector('#access input')))
    await page.waitForTimeout(80)
    const afterInput = await Z(page)
    check(bname, 'cmd + in the chat input prevents and leaves canvas alone', inInput.prevented && near(afterInput.w, afterFrame.w, 0.01), `prevented=${inInput.prevented} w ${afterFrame.w.toFixed(1)}→${afterInput.w.toFixed(1)}`)
    await page.close()
  }

  {
    const page = await openPage(browser)
    await page.evaluate(HELPERS)
    const ta = await page.evaluate(() => {
      const f = __chk.frame(), d = f.contentDocument
      return { main: getComputedStyle(document.getElementById('surface')).touchAction, frame: getComputedStyle(d.documentElement).touchAction, body: d.body ? getComputedStyle(d.body).touchAction : '' }
    })
    check(bname, 'touch-action is none on stage and live page', ta.main === 'none' && (ta.frame === 'none' || ta.body === 'none'), JSON.stringify(ta))
    const c = await page.evaluate(() => __chk.center())
    const steps = [['pointerdown', 1, c.x - 50, c.y], ['pointerdown', 2, c.x + 50, c.y], ['pointermove', 1, c.x - 100, c.y], ['pointermove', 2, c.x + 100, c.y], ['pointerup', 1, c.x - 100, c.y], ['pointerup', 2, c.x + 100, c.y]]
    const before = await Z(page)
    const evs = await page.evaluate(s => __chk.pointers(document, s), steps)
    await page.waitForTimeout(80)
    const after = await Z(page)
    check(bname, 'touch pinch over stage zooms canvas', near(after.w / before.w, 2, 0.05), `ratio=${(after.w / before.w).toFixed(3)}`)
    const backSteps = [['pointerdown', 3, c.x - 100, c.y], ['pointerdown', 4, c.x + 100, c.y], ['pointermove', 3, c.x - 50, c.y], ['pointermove', 4, c.x + 50, c.y], ['pointerup', 3, c.x - 50, c.y], ['pointerup', 4, c.x + 50, c.y]]
    await page.evaluate(s => __chk.pointers(document, s), backSteps)
    await page.waitForTimeout(80)
    const restored = await Z(page)
    const fb = await Z(page)
    const fe = await page.evaluate(s => __chk.pinchFrame(s), [['pointerdown', 5, c.x - 50, c.y], ['pointerdown', 6, c.x + 50, c.y], ['pointermove', 5, c.x - 100, c.y], ['pointermove', 6, c.x + 100, c.y], ['pointerup', 5, c.x - 100, c.y], ['pointerup', 6, c.x + 100, c.y]])
    await page.waitForTimeout(80)
    const afterFramePinch = await Z(page)
    check(bname, 'touch pinch over live page zooms canvas', near(afterFramePinch.w / fb.w, 2, 0.05), `ratio=${(afterFramePinch.w / fb.w).toFixed(3)}`)
    const panSteps = [['pointerdown', 7, c.x - 80, c.y], ['pointerdown', 8, c.x + 80, c.y], ['pointermove', 7, c.x - 20, c.y], ['pointermove', 8, c.x + 140, c.y], ['pointerup', 7, c.x - 20, c.y], ['pointerup', 8, c.x + 140, c.y]]
    const pb = await Z(page)
    await page.evaluate(s => __chk.pointers(document, s), panSteps)
    await page.waitForTimeout(80)
    const pa = await Z(page)
    check(bname, 'touch pinch pans canvas with the fingers', near(pa.x - pb.x, 60, 2), `dx=${(pa.x - pb.x).toFixed(1)}`)
    await page.close()
  }
}

for (const [, b] of browsers) await b.close()
srv.close()
const failed = results.filter(r => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
process.exitCode = failed.length ? 1 : 0
