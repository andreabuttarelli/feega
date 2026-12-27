// Page host: puts one live page in each device and carries text between the pages and the Blood app.
const W = { 0: 1440, 1: 393, 2: 820, 3: 1920 }
const PANEL_FIRST = 200, PANEL_LAST = 299
const box = document.createElement('div')
box.style.cssText = 'position:absolute;inset:0;pointer-events:none'
document.getElementById('labels').after(box)
const dots = document.createElement('div'); box.append(dots)
const all = new Map(), pageHeights = new Map(); let route = '', lastApp = '', live = false, last = '', ids = 0, pending = false
const enc = new TextEncoder(), dec = new TextDecoder(), clean = s => String(s).replace(/[\t\n]+/g, ' ').trim()
const B = () => globalThis.blood
const engine = () => globalThis.feegaEngine ?? { linked: false, url: '', route: '/' }
function pageSrc() {
  const e = engine()
  if (!e.linked || !e.url) return ''
  try { return new URL(route || e.route || '/', e.url).href } catch { return '' }
}
// WebKit sends wheel into a cross-origin frame whatever its pointer-events, so a layer covers it and hands events to the canvas.
function shield() {
  const d = document.createElement('div')
  d.style.cssText = 'position:absolute;inset:0;pointer-events:auto;touch-action:none'
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel']) {
    d.addEventListener(type, e => { e.preventDefault(); document.getElementById('surface').dispatchEvent(new e.constructor(type, e)) }, { passive: false })
  }
  return d
}
function sync() {
  const e = engine()
  if (e.route && e.route !== lastApp) { lastApp = e.route; route = e.route }
  const src = pageSrc()
  for (const [slot, one] of all) {
    one.note.style.display = src ? 'none' : 'flex'
    one.f.style.display = src ? 'block' : 'none'
    if (src) {
      if (one.f.getAttribute('src') !== src) { pageHeights.delete(slot); one.f.src = src }
    } else if (one.f.hasAttribute('src')) { pageHeights.delete(slot); one.f.removeAttribute('src') }
  }
}
addEventListener('feega-engine', sync)
function hearHeight(e) {
  const d = e.data
  if (!d || d.type !== 'feega:height' || !(d.documentHeight > 0)) { return }
  let slot = -1
  for (const [key, one] of all) { if (one.f.contentWindow === e.source) { slot = key } }
  if (slot !== 0) { return }
  const h = Math.round(d.documentHeight)
  if (pageHeights.get(slot) === h) { return }
  pageHeights.set(slot, h)
  say(`engine\nheight\t${slot}\t${h}`)
}
addEventListener('message', hearHeight)
function buffer(n, fn) { const { e } = B(), p = e.blood_alloc(n, 16) >>> 0; try { return fn(p, new Uint8Array(e.memory.buffer, p, n)) } finally { e.blood_free(p, n) } }
function say(t) { const b = enc.encode(t); buffer(b.length, (p, m) => { m.set(b); B().e.host_say(B().handle, p, b.length) }); B().wake() }
function ask() { return buffer(65536, p => { const n = B().e.host_ask(B().handle, p, 65536) >>> 0; return dec.decode(new Uint8Array(B().e.memory.buffer, p, n)) }) }
const doc = s => all.get(s)?.f.contentDocument
const idOf = el => (el.dataset.bid ||= 'b' + ++ids)
const own = el => [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join(' ').trim()
const name = el => { const t = own(el).slice(0, 22); const n = el.tagName.toLowerCase(); return t || ({ nav: 'Nav', main: 'Main', form: 'Form', ul: 'List', li: 'Row', input: 'Input', button: 'Button' }[n] || n) }
function find(id) { for (const [s] of all) { const el = doc(s)?.querySelector(`[data-bid="${id}"]`); if (el) return [s, el] } return [] }
function pick(slot, el) {
  const r = el.getBoundingClientRect(), c = all.get(slot).f.contentWindow.getComputedStyle(el), up = []
  for (let p = el; p && p.tagName !== 'BODY' && up.length < 4; p = p.parentElement) up.unshift(name(p))
  const press = /^(A|BUTTON|INPUT)$/.test(el.tagName) ? 1 : 0
  const title = el.tagName === 'BUTTON' ? 'Button' : el.tagName === 'A' ? 'Link' : name(el)
  say(['pick', slot, idOf(el), title, r.x, r.y, r.width, r.height, own(el), up.join(' › '), c.padding, c.fontSize, c.borderRadius, press].map(clean).join('\t'))
}
function layers() {
  const d = doc(0); if (!d?.body) return
  const out = ['layers'], walk = (el, n) => { if (/^(SCRIPT|STYLE)$/.test(el.tagName) || el.id === 'svelte-announcer') return; const kids = [...el.children]; if (!(el.tagName === 'DIV' && el.style.display === 'contents')) out.push([idOf(el), n, clean(name(el)), kids.length ? 1 : 0].join('\t')); kids.forEach(k => walk(k, n + (el.style.display === 'contents' ? 0 : 1))) }
  ;[...d.body.children].forEach(k => walk(k, 0)); say(out.join('\n'))
}
// The same edit goes to the matching element of every device.
function twins(id) { const [slot, el] = find(id); if (!el) return []; const path = []; for (let p = el; p.parentElement; p = p.parentElement) path.unshift([...p.parentElement.children].indexOf(p)); return [...all.keys()].map(s => path.reduce((n, i) => n?.children[i], doc(s)?.documentElement)).filter(Boolean) }
function handle(what) {
  const [verb, a, b, c] = what.split('\t')
  if (verb === 'page') { route = a; sync(); return }
  if (verb === 'send') { globalThis.feegaSend?.(what.slice(5)); return }
  if (verb === 'at') { const el = doc(+a)?.elementFromPoint(+b, +c); if (el) pick(+a, el); return }
  if (verb === 'select') { const [s, el] = find(a); if (el) pick(s, el); return }
  const els = twins(a), [slot, me] = find(a); if (!me) return
  if (verb === 'remove') { els.forEach(el => el.remove()); layers(); return }
  for (const el of els) {
    if (verb === 'grow') { el.style.minWidth = el.style.minHeight = '44px' }
    else if (b === 'text') { const t = [...el.childNodes].find(n => n.nodeType === 3 && n.data.trim()); if (t) t.data = c; else el.append(c) }
    else el.style.setProperty(b, /^\d+(\.\d+)?$/.test(c.trim()) ? c.trim() + 'px' : c)
  }
  pick(slot, me); if (b === 'text') layers()
}
let stage = { l: 0, t: 0, w: innerWidth, h: innerHeight }
let panels = []
function pump() { pending = false; const t = ask(), i = t.indexOf('|'); live = t.slice(0, i) === 'true'; box.classList.toggle('live', live); const j = t.indexOf('|', i + 1); if (j > 0) { const seq = t.slice(i + 1, j); if (seq !== last) { last = seq; handle(t.slice(j + 1)) } } }
function panelHoles(l, t, w, h) {
  const pts = [`0px 0px`, `${w}px 0px`, `${w}px ${h}px`, `0px ${h}px`]
  let cut = false
  for (const [px, py, pw, ph] of panels) {
    const x0 = Math.max(px, l), y0 = Math.max(py, t), x1 = Math.min(px + pw, l + w), y1 = Math.min(py + ph, t + h)
    if (x1 - x0 < 0.5 || y1 - y0 < 0.5) continue
    const a = x0 - l, b = y0 - t, c = x1 - l, d = y1 - t
    pts.push(`${a}px ${b}px`, `${c}px ${b}px`, `${c}px ${d}px`, `${a}px ${d}px`)
    cut = true
  }
  return cut ? `polygon(evenodd, ${pts.join(', ')})` : ''
}
globalThis.placeSurfaces = list => {
  const seen = new Set()
  panels = []
  for (const s of list) {
    if (s.slotId < PANEL_FIRST || s.slotId > PANEL_LAST || !s.visible) continue
    const [x, y, w, h] = s.rect
    if (w > 0 && h > 0) panels.push([x, y, w, h])
  }
  for (let i = 0; i < panels.length; i++) {
    for (let j = i + 1; j < panels.length; j++) {
      const [ax, ay, aw, ah] = panels[i], [bx, by, bw, bh] = panels[j]
      if (ax >= bx + bw || bx >= ax + aw || ay >= by + bh || by >= ay + ah) continue
      const x = Math.min(ax, bx), y = Math.min(ay, by)
      panels[i] = [x, y, Math.max(ax + aw, bx + bw) - x, Math.max(ay + ah, by + bh) - y]
      panels.splice(j, 1)
      j = i
    }
  }
  if (!list.some(s => s.slotId === 100)) dots.style.display = 'none'
  for (const s of list) {
    if (s.slotId === 100) { const [x, y, z] = s.rect, [l, t, w, h] = s.clip; stage = { l, t, w, h }; dots.style.cssText = `position:absolute;left:${l}px;top:${t}px;width:${w}px;height:${h}px;background:radial-gradient(circle,#3a3a3a 1px,transparent 1.2px) ${x - l - z / 2}px ${y - t - z / 2}px/${z}px ${z}px;border-radius:24px;clip-path:${panelHoles(l, t, w, h) || 'none'}`; continue }
    if (s.slotId >= PANEL_FIRST && s.slotId <= PANEL_LAST) continue
    seen.add(s.slotId); let e = all.get(s.slotId)
    if (!e) {
      const w = document.createElement('div'), f = document.createElement('iframe'), note = document.createElement('div')
      w.className = 'page'; w.style.cssText = 'position:absolute;left:0;top:0'
      f.title = 'Live page'; f.tabIndex = -1; f.style.cssText = 'display:none;border:0'
      note.textContent = 'engine not connected'
      note.style.cssText = 'position:absolute;inset:0;display:none;align-items:center;justify-content:center;color:#6f6c66;font:13px "Feega Layout",system-ui,sans-serif'
      f.onload = () => { if (s.slotId === 0) setTimeout(layers, 150); wireFrame(f) }
      w.append(f, note, shield()); box.append(w); all.set(s.slotId, e = { w, f, note }); sync()
    }
    const [x, y, pw, ph] = s.rect, [cx, cy, cw, ch] = s.clip, l = Math.max(x, cx), t = Math.max(y, cy), r = Math.min(x + pw, cx + cw), b = Math.min(y + ph, cy + ch), z = pw / W[s.slotId]
    const show = s.visible && r > l && b > t; e.w.style.visibility = show ? '' : 'hidden'; if (!show) continue
    // Moving with transforms keeps the page's own layout and raster.
    e.w.style.width = r - l + 'px'; e.w.style.height = b - t + 'px'; e.w.style.transform = `translate(${l}px,${t}px)`
    const cut = panelHoles(l, t, r - l, b - t)
    if (e.cut !== cut) { e.cut = cut; e.w.style.clipPath = cut }
    if (e.h !== ph / z) { e.f.style.width = W[s.slotId] + 'px'; e.f.style.height = ph / z + 'px'; e.h = ph / z }
    e.f.style.transform = `translate(${x - l}px,${y - t}px) scale(${z})`
  }
  // A device outside the canvas keeps its page, hidden.
  for (const [k, e] of all) if (!seen.has(k)) e.w.style.visibility = 'hidden'
  if (!pending) { pending = true; queueMicrotask(pump) }
}
function overDock(x, y) {
  const cs = globalThis.lastF?.controls || []
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity
  for (const c of cs) {
    if (c.role !== 7 || !c.rect) continue
    const [cx, cy, cw, ch] = c.rect
    if (cx < stage.l || cx + cw > stage.l + stage.w || cy < stage.t || cy + ch > stage.t + stage.h || cy < stage.t + stage.h - 100) continue
    l = Math.min(l, cx); t = Math.min(t, cy); r = Math.max(r, cx + cw); b = Math.max(b, cy + ch)
  }
  return l < r && x >= l - 6 && x <= r + 6 && y >= t - 6 && y <= b + 6
}
const overPanel = (x, y) => panels.some(([l, t, w, h]) => x >= l && x <= l + w && y >= t && y <= t + h)
const zoomable = (x, y) => x >= stage.l && x <= stage.l + stage.w && y >= stage.t && y <= stage.t + stage.h && !overDock(x, y) && !overPanel(x, y)
const wheelFactor = e => Math.min(1.25, Math.max(0.8, Math.exp(-e.deltaY * 0.01)))
function zoomAt(by, x, y) { if (zoomable(x, y)) { say(['zoom', by, x, y].join('\t')) } }
function panBy(dx, dy) { if (dx || dy) { say(['pan', dx, dy].join('\t')) } }
function onWheel(e) {
  if (!e.ctrlKey && !e.metaKey) return
  e.preventDefault(); e.stopImmediatePropagation()
  zoomAt(wheelFactor(e), e.clientX, e.clientY)
}
let gestureLast = 1
function gestureStart(e) { e.preventDefault(); e.stopImmediatePropagation(); gestureLast = 1 }
function gestureChange(e, x, y) {
  e.preventDefault(); e.stopImmediatePropagation()
  const scale = e.scale ?? 1, by = gestureLast > 0 ? scale / gestureLast : 1
  gestureLast = scale
  if ((navigator.maxTouchPoints || 0) === 0 && by > 0) { zoomAt(by, x, y) }
}
function gestureEnd(e) { e.preventDefault(); e.stopImmediatePropagation() }
const editable = t => !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable === true)
function keyZoom(e) {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return null
  const code = e.code || ''
  if (code === 'Equal' || code === 'NumpadAdd' || e.key === '+' || e.key === '=') return 1.25
  if (code === 'Minus' || code === 'NumpadSubtract' || e.key === '-' || e.key === '_') return 0.8
  if (code === 'Digit0' || code === 'Numpad0' || e.key === '0') return 'fit'
  return null
}
function onKey(e) {
  const action = keyZoom(e)
  if (!action) return
  e.preventDefault(); e.stopImmediatePropagation()
  if (editable(e.target)) return
  if (action === 'fit') { say('fit'); return }
  const x = stage.l + stage.w / 2, y = stage.t + stage.h / 2
  say(['zoom', action, x, y].join('\t'))
}
function topOf(f, x, y) {
  const r = f.getBoundingClientRect(), win = f.contentWindow
  return [r.left + x * (r.width / ((win && win.innerWidth) || 1)), r.top + y * (r.height / ((win && win.innerHeight) || 1))]
}
function pinchOn(doc, map) {
  const down = new Map()
  const pair = () => { const [a, b] = [...down.values()]; return b ? [a, b] : null }
  const span = ([a, b]) => Math.hypot(a.x - b.x, a.y - b.y)
  const mid = ([a, b]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  let prev = null
  const down$ = e => {
    if (e.pointerType !== 'touch') return
    down.set(e.pointerId, map(e))
    if (down.size === 2) prev = pair()
  }
  const move$ = e => {
    if (!down.has(e.pointerId)) return
    down.set(e.pointerId, map(e))
    if (down.size !== 2 || !prev) return
    const now = pair(), s0 = span(prev), s1 = span(now)
    if (s0 <= 0) { prev = now; return }
    const m0 = mid(prev), m1 = mid(now)
    if (!zoomable(m1.x, m1.y)) { prev = now; return }
    panBy(m1.x - m0.x, m1.y - m0.y)
    if (s1 > 0 && s1 !== s0) { zoomAt(s1 / s0, m1.x, m1.y) }
    prev = now
    if (down.size === 2) { e.preventDefault() }
  }
  const up$ = e => { if (down.delete(e.pointerId)) { prev = down.size === 2 ? pair() : null } }
  doc.addEventListener('pointerdown', e => { down$(e); if (e.pointerType === 'touch' && down.size === 2) { e.preventDefault() } }, { capture: true })
  doc.addEventListener('pointermove', move$, { capture: true })
  doc.addEventListener('pointerup', up$, { capture: true })
  doc.addEventListener('pointercancel', up$, { capture: true })
}
const wired = new WeakSet()
function wireFrame(f) {
  const doc = f.contentDocument, win = f.contentWindow
  if (!doc || !win || wired.has(doc)) return
  wired.add(doc)
  if (doc.documentElement) { doc.documentElement.style.touchAction = 'none' }
  if (doc.body) { doc.body.style.touchAction = 'none' }
  doc.addEventListener('wheel', e => {
    if (!e.ctrlKey && !e.metaKey) return
    e.preventDefault(); e.stopImmediatePropagation()
    const [x, y] = topOf(f, e.clientX, e.clientY)
    zoomAt(wheelFactor(e), x, y)
  }, { capture: true, passive: false })
  doc.addEventListener('gesturestart', gestureStart, { capture: true, passive: false })
  doc.addEventListener('gesturechange', e => {
    const [x, y] = topOf(f, e.clientX ?? 0, e.clientY ?? 0)
    gestureChange(e, x, y)
  }, { capture: true, passive: false })
  doc.addEventListener('gestureend', gestureEnd, { capture: true, passive: false })
  doc.addEventListener('keydown', onKey, { capture: true })
  pinchOn(doc, e => { const [x, y] = topOf(f, e.clientX, e.clientY); return { x, y } })
}
addEventListener('wheel', onWheel, { passive: false, capture: true })
addEventListener('gesturestart', gestureStart, { capture: true, passive: false })
addEventListener('gesturechange', e => gestureChange(e, e.clientX ?? 0, e.clientY ?? 0), { capture: true, passive: false })
addEventListener('gestureend', gestureEnd, { capture: true, passive: false })
addEventListener('keydown', onKey, { capture: true })
pinchOn(document, e => ({ x: e.clientX, y: e.clientY }))
