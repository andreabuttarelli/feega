const W = { 0: 1440, 1: 390, 2: 768, 3: 1920 }
const PANEL_FIRST = 200, PANEL_LAST = 299
const PLAY_SLOT = 300
const box = document.createElement('div')
box.style.cssText = 'position:absolute;inset:0;pointer-events:none'
document.getElementById('labels').after(box)
const dots = document.createElement('div'); box.append(dots)
dots.append(document.createElement('div'))
const sheet = document.createElement('div'), world = document.createElement('div')
sheet.style.cssText = 'position:absolute;left:0;top:0;overflow:hidden;pointer-events:none'
world.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0;will-change:transform'
sheet.append(world); box.append(sheet)
let camera = ''
const SETTLE_MS = 250
const HOLD_QUIET_MS = 120, HOLD_REDRAW_MS = 100, HOLD_RENEW_MS = 1500, HOLD_REDRAW_RATIO = 1.8
const HOLDS = globalThis.feegaDesktop?.stretchesPages === true
let movingNow = false, settleTimer = 0, lastZoom = 0
const resting = new Set()
let wheelPanX = 0, wheelPanY = 0, wheelZoom = 1, wheelAt = null, wheelRaf = 0
const all = new Map(), pageHeights = new Map(); let route = '', lastApp = '', live = false, last = '', ids = 0, pending = false
const enc = new TextEncoder(), dec = new TextDecoder(), clean = s => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const B = () => globalThis.blood
const engine = () => globalThis.feegaEngine ?? { linked: false, url: '', route: '/' }
const inspections = new Map()
let inspectSeq = 0
let hoverWant = null, hoverRaf = 0, hoverBusy = false, hoverSlot = -1, hoverShown = false
const play = { active: false, entry: null, paths: [], index: 0, current: '', full: false, last: null, close: null }
function pageSrc() {
  const e = engine()
  if (!e.linked || !e.url) return ''
  try { return new URL(route || e.route || '/', e.url).href } catch { return '' }
}
function shield(slot) {
  const d = document.createElement('div')
  d.className = 'shield'
  d.dataset.slot = String(slot)
  d.style.cssText = 'position:absolute;inset:0;pointer-events:auto;touch-action:none'
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel']) {
    d.addEventListener(type, e => { e.preventDefault(); document.getElementById('surface').dispatchEvent(new e.constructor(type, e)) }, { passive: false })
  }
  d.addEventListener('pointermove', e => aimHover(slot, e))
  d.addEventListener('pointerleave', clearHover)
  return d
}
function sync() {
  const e = engine()
  if (e.route && e.route !== lastApp) { lastApp = e.route; route = e.route }
  const src = pageSrc()
  for (const [slot, one] of all) {
    if (slot === PLAY_SLOT) continue
    one.note.style.display = src ? 'none' : 'flex'
    one.p.style.background = src ? '' : '#fff'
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
  if (slot < 0 || slot === PLAY_SLOT) { return }
  const h = Math.round(d.documentHeight)
  if (pageHeights.get(slot) === h) { return }
  pageHeights.set(slot, h)
  say(`engine\nheight\t${slot}\t${h}`)
}
addEventListener('message', hearHeight)
function noteMove() {
  if (!movingNow) {
    movingNow = true
    hoverWant = null
    hoverSlot = -1
    hoverShown = false
    sayPage(['moving\t1'])
  }
  clearTimeout(settleTimer)
  settleTimer = setTimeout(moveSettled, SETTLE_MS)
  restPages(true)
}
function moveSettled() {
  settleTimer = 0
  movingNow = false
  restPages(false)
  sayPage(['moving\t0'])
}
function restPages(on) {
  for (const [slot, one] of all) {
    if (slot === PLAY_SLOT || !one.f) continue
    if (on) {
      if (resting.has(one.f) || !one.f.getAttribute('src')) continue
      resting.add(one.f)
      tellPage(one.f, { type: 'feega:rest', on: true })
    }
  }
  if (!on) {
    for (const f of resting) tellPage(f, { type: 'feega:rest', on: false })
    resting.clear()
  }
}
globalThis.feegaCalm = { moving: () => movingNow }
function zoomHold() {
  let turn = Date.now(), held = null, last = null, quiet = 0, again = 0
  const outgrown = scale => held !== null && (Math.max(scale / held.scale, held.scale / scale) > HOLD_REDRAW_RATIO || Date.now() - held.since > HOLD_RENEW_MS)
  const release = () => {
    if (!held) return
    held = null
    globalThis.feegaSend?.(JSON.stringify({ kind: 'free-pages', turn }))
  }
  const stop = () => {
    clearTimeout(quiet)
    clearTimeout(again)
    again = 0
    release()
  }
  const start = scale => {
    turn = Math.max(turn + 1, Date.now())
    held = { scale, since: Date.now() }
    for (const [slot, one] of all) {
      if (slot !== PLAY_SLOT && one.f?.getAttribute('src')) { tellPage(one.f, { type: 'feega:page-hold', turn }) }
    }
  }
  const zoomed = scale => {
    clearTimeout(quiet)
    quiet = setTimeout(stop, HOLD_QUIET_MS)
    if (again) return
    if (outgrown(scale)) {
      release()
      again = setTimeout(() => { again = 0; start(last) }, HOLD_REDRAW_MS)
      return
    }
    if (!held) start(scale)
  }
  return {
    seen(scale) {
      const changed = last !== null && last !== scale
      last = scale
      HOLDS && changed && zoomed(scale)
      if (!HOLDS) stop()
    },
    stop
  }
}
const holds = zoomHold()
function buffer(n, fn) { const { e } = B(), p = e.blood_alloc(n, 16) >>> 0; try { return fn(p, new Uint8Array(e.memory.buffer, p, n)) } finally { e.blood_free(p, n) } }
function say(t) { const b = enc.encode(t); buffer(b.length, (p, m) => { m.set(b); B().e.host_say(B().handle, p, b.length) }); B().wake() }
function sayPage(rows) { say(['page', ...rows].join('\n')) }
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
function twins(id) { const [slot, el] = find(id); if (!el) return []; const path = []; for (let p = el; p.parentElement; p = p.parentElement) path.unshift([...p.parentElement.children].indexOf(p)); return [...all.keys()].map(s => path.reduce((n, i) => n?.children[i], doc(s)?.documentElement)).filter(Boolean) }
function slotOf(source) {
  for (const [slot, one] of all) { if (one.f && one.f.contentWindow === source) return slot }
  return null
}
function inspectAt(slot, x, y, done) {
  const one = all.get(slot)
  const win = one?.f?.contentWindow
  if (!win || !one.f.getAttribute('src')) { done(null); return }
  const id = ++inspectSeq
  const timer = setTimeout(() => { if (inspections.delete(id)) done(null) }, 1500)
  inspections.set(id, { slot, done, timer })
  win.postMessage({ type: 'feega:inspect', id, x, y }, '*')
}
function pickRow(slot, result) {
  const rect = result.rect ?? { x: 0, y: 0, width: 0, height: 0 }
  const styles = result.styles ?? {}
  const tag = (result.html ?? '').match(/^<([a-zA-Z][\w-]*)/)?.[1] ?? ''
  const src = result.source ?? { file: '', line: 0, col: 0 }
  const id = `${src.file}:${src.line}:${src.col}`
  const self = clean(result.name || tag || 'element')
  const chain = Array.isArray(result.ancestors) ? result.ancestors.map(a => clean(a?.name)).filter(n => n && n !== 'html' && n !== 'body') : []
  const parts = [...chain, self]
  const crumbs = ((result.ancestors?.length ?? 0) + 1 > 3 && parts.length > 0 ? `… › ${parts.slice(-3).join(' › ')}` : parts.join(' › '))
  const side = key => clean(styles[key] ?? '0px')
  const [pt, pr, pb, pl] = ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'].map(side)
  const pad = pt === pr && pr === pb && pb === pl ? pt : (pt === pb && pr === pl ? `${pt} ${pr}` : `${pt} ${pr} ${pb} ${pl}`)
  const text = clean(result.rendered ?? result.text ?? '')
  const press = /^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/i.test(tag) ? 1 : 0
  return ['pick', slot, id, self, rect.x, rect.y, rect.width, rect.height, text, crumbs, pad, clean(styles['font-size'] ?? ''), clean(styles['border-radius'] ?? ''), press].map(clean).join('\t')
}
function emitPick(slot, result) { if (result) say(pickRow(slot, result)) }
globalThis.feegaPick = emitPick
function atStyle(slot, x, y) {
  inspectAt(slot, x, y, result => emitPick(slot, result))
}
function aimHover(slot, event) {
  if (play.active || movingNow || event.pointerType === 'touch' || event.buttons !== 0) return
  const one = all.get(slot)
  if (!one) return
  const rect = one.f.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return
  const styleW = one.f.offsetWidth || W[slot] || W[0]
  const x = (event.clientX - rect.left) * styleW / rect.width
  const y = (event.clientY - rect.top) * styleW / rect.width
  if (x < 0 || y < 0 || x > styleW || y > styleW * (rect.height / rect.width)) { clearHover(); return }
  hoverWant = { slot, x, y }
  if (!hoverRaf && !hoverBusy) hoverRaf = requestAnimationFrame(flushHover)
}
function clearHover() {
  hoverWant = null
  hoverSlot = -1
  if (hoverShown) { hoverShown = false; sayPage(['hover']) }
}
function flushHover() {
  hoverRaf = 0
  if (hoverBusy || !hoverWant || play.active || movingNow) return
  const job = hoverWant
  hoverWant = null
  hoverBusy = true
  hoverSlot = job.slot
  inspectAt(job.slot, job.x, job.y, result => {
    hoverBusy = false
    if (play.active || movingNow) { clearHover(); return }
    if (hoverSlot !== job.slot) { if (hoverWant) hoverRaf = requestAnimationFrame(flushHover); return }
    if (!result || !result.source || String(result.source.file).startsWith('(')) {
      if (hoverShown) { hoverShown = false; sayPage(['hover']) }
    } else {
      const r = result.rect ?? { x: 0, y: 0, width: 0, height: 0 }
      hoverShown = true
      sayPage([['hover', job.slot, r.x, r.y, r.width, r.height].join('\t')])
    }
    if (hoverWant) hoverRaf = requestAnimationFrame(flushHover)
  })
}
function playUrl(path) {
  try { return new URL(path || '/', engine().url || location.origin).href } catch { return '' }
}
function playFrame() { return play.entry?.f ?? null }
function emitHist() { sayPage([['playhist', play.index > 0 ? '1' : '0', play.index < play.paths.length - 1 ? '1' : '0'].join('\t')]) }
function newPlayFrame() {
  const f = document.createElement('iframe')
  f.title = 'Live page'
  f.tabIndex = -1
  f.setAttribute('name', 'feega-play')
  f.style.cssText = 'position:absolute;left:0;top:0;display:block;border:0;background:#fff;transform-origin:0 0;pointer-events:auto'
  return f
}
function ensurePlay() {
  if (play.entry) return play.entry
  const w = document.createElement('div')
  w.className = 'page play-page'
  w.style.cssText = 'position:absolute;left:0;top:0;overflow:hidden;background:#fff;pointer-events:auto;visibility:hidden'
  const f = newPlayFrame()
  w.append(f)
  box.append(w)
  play.entry = { w, f, play: true }
  all.set(PLAY_SLOT, play.entry)
  return play.entry
}
function resetPlay() {
  const e = ensurePlay()
  const start = route || '/'
  play.paths = [start]
  play.index = 0
  play.current = start
  const url = pageSrc() || playUrl(start)
  if (url) e.f.src = url
  emitHist()
}
function trackPlay(path) {
  const p = String(path || '/').replace(/^$/, '/')
  if (play.paths.length === 0) { play.paths = [p]; play.index = 0; play.current = p; emitHist(); return }
  if (play.current === p || play.paths[play.index] === p) { play.current = p; return }
  play.paths = play.paths.slice(0, play.index + 1)
  play.paths.push(p)
  play.index = play.paths.length - 1
  play.current = p
  emitHist()
}
function applyPlayGeometry(one, surf) {
  const [x, y, pw, ph] = surf.rect
  const [cx, cy, cw, ch] = surf.clip
  const l = Math.max(x, cx), t = Math.max(y, cy), r = Math.min(x + pw, cx + cw), b = Math.min(y + ph, cy + ch)
  if (!surf.visible || r <= l || b <= t) { one.w.style.visibility = 'hidden'; return }
  if (play.full) { applyPlayFull(); return }
  const w = r - l, h = b - t
  one.w.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px;overflow:hidden;background:#fff;pointer-events:auto;transform:translate(${l}px,${t}px)`
  one.f.style.position = 'absolute'
  one.f.style.left = '0'
  one.f.style.top = '0'
  one.f.style.width = `${w}px`
  one.f.style.height = `${h}px`
  one.f.style.transform = 'none'
  one.f.style.transformOrigin = '0 0'
  one.f.style.display = 'block'
  one.f.style.border = '0'
  one.f.style.background = '#fff'
  one.f.style.pointerEvents = 'auto'
}
function applyPlayFull() {
  const one = play.entry
  if (!one) return
  if (!play.full) {
    if (play.close) { play.close.remove(); play.close = null }
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    if (play.last) applyPlayGeometry(one, play.last)
    return
  }
  const device = W[0] || 1440
  const scale = innerWidth / device
  one.w.style.cssText = 'position:fixed;inset:0;z-index:120;overflow:hidden;background:#161616;pointer-events:auto'
  one.f.style.position = 'absolute'
  one.f.style.left = '0'
  one.f.style.top = '0'
  one.f.style.width = `${device}px`
  one.f.style.height = `${innerHeight / scale}px`
  one.f.style.transform = `translate(0px,0px) scale(${scale})`
  one.f.style.transformOrigin = '0 0'
  if (!play.close) {
    const b = document.createElement('button')
    b.type = 'button'
    b.setAttribute('aria-label', 'Exit full screen')
    b.textContent = '×'
    b.style.cssText = 'position:absolute;top:14px;right:14px;width:32px;height:32px;border:0;border-radius:16px;background:#1c1c1c;color:#f1efe9;font:18px system-ui;cursor:pointer;z-index:2;pointer-events:auto'
    b.addEventListener('click', () => setPlayFull(false))
    one.w.append(b)
    play.close = b
  }
  one.w.requestFullscreen?.().catch(() => {})
}
function setPlayFull(on) {
  play.full = on
  applyPlayFull()
}
function playOp(op) {
  if (op === 'browser') {
    const one = ensurePlay()
    if (one.f.src) globalThis.open?.(one.f.src, '_blank', 'noopener')
    return
  }
  if (!play.active) return
  if (op === 'back' && play.index > 0) {
    play.index -= 1
    play.current = play.paths[play.index]
    loadPlay(play.current)
    emitHist()
    return
  }
  if (op === 'forward' && play.index < play.paths.length - 1) {
    play.index += 1
    play.current = play.paths[play.index]
    loadPlay(play.current)
    emitHist()
    return
  }
  if (op === 'reload') {
    const one = ensurePlay()
    const url = playUrl(play.current || route || '/')
    if (!url) return
    const fresh = newPlayFrame()
    one.f.replaceWith(fresh)
    one.f = fresh
    one.f.src = url
    if (play.last) applyPlayGeometry(one, play.last)
    return
  }
  if (op === 'full') setPlayFull(!play.full)
}
function loadPlay(path) {
  const one = ensurePlay()
  const url = playUrl(path)
  if (url && one.f.src !== url) one.f.src = url
  else if (url) { const fresh = newPlayFrame(); one.f.replaceWith(fresh); one.f = fresh; one.f.src = url }
  if (play.last) applyPlayGeometry(one, play.last)
}
function updatePlay(surf) {
  clearHover()
  if (!play.active) {
    play.active = true
    play.full = false
    ensurePlay()
    resetPlay()
  }
  play.last = surf
  dots.style.display = 'none'
  const one = ensurePlay()
  applyPlayGeometry(one, surf)
  for (const [k, other] of all) { if (k !== PLAY_SLOT) other.p.style.visibility = 'hidden' }
  sheet.style.visibility = 'hidden'
}
function stopPlay() {
  if (!play.active) return
  play.active = false
  play.full = false
  if (play.close) { play.close.remove(); play.close = null }
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
  if (play.entry) play.entry.w.style.cssText = 'position:absolute;left:0;top:0;overflow:hidden;background:#fff;pointer-events:auto;visibility:hidden'
  dots.style.display = ''
  clearHover()
  sayPage(['playhist\t0\t0'])
}
function handle(what) {
  const [verb, a, b, c] = what.split('\t')
  if (verb === 'page') { route = a; sync(); return }
  if (verb === 'send') {
    if (a && a.includes('"__page"')) {
      try { const m = JSON.parse(a); if (m && m.kind === '__page') { playOp(m.op); return } } catch {}
    }
    globalThis.feegaSend?.(what.slice(5)); return
  }
  if (verb === 'at') { atStyle(+a, +b, +c); return }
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
  const home = '0px 0px'
  const pts = [home, `${w}px 0px`, `${w}px ${h}px`, `0px ${h}px`, home]
  let cut = false
  for (const [px, py, pw, ph] of panels) {
    const x0 = Math.max(px, l), y0 = Math.max(py, t), x1 = Math.min(px + pw, l + w), y1 = Math.min(py + ph, t + h)
    if (x1 - x0 < 0.5 || y1 - y0 < 0.5) continue
    const a = x0 - l, b = y0 - t, c = x1 - l, d = y1 - t
    pts.push(`${a}px ${b}px`, `${c}px ${b}px`, `${c}px ${d}px`, `${a}px ${d}px`, `${a}px ${b}px`, home)
    cut = true
  }
  return cut ? `polygon(evenodd, ${pts.join(', ')})` : ''
}
globalThis.placeSurfaces = list => {
  const playing = list.find(s => s.slotId === PLAY_SLOT)
  if (playing) {
    updatePlay(playing)
    if (!pending) { pending = true; queueMicrotask(pump) }
    return
  }
  if (play.active) stopPlay()
  const seen = new Set()
  sheet.style.visibility = ''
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
    if (s.slotId === 100) { const [x, y, z] = s.rect, [l, t, w, h] = s.clip; stage = { l, t, w, h }; placeDots(x, y, z, l, t, w, h); continue }
    if (s.slotId >= PANEL_FIRST && s.slotId <= PANEL_LAST) continue
    seen.add(s.slotId); let e = all.get(s.slotId)
    if (!e) {
      const p = document.createElement('div'), f = document.createElement('iframe'), note = document.createElement('div')
      f.dataset.slot = String(s.slotId)
      p.className = 'page'; p.style.cssText = 'position:absolute;left:0;top:0;contain:layout style'
      f.title = 'Live page'; f.tabIndex = -1; f.style.cssText = 'display:none;border:0;width:100%;height:100%;background:#fff'
      note.textContent = 'engine not connected'
      note.style.cssText = 'position:absolute;inset:0;display:none;align-items:center;justify-content:center;color:#6f6c66;font:13px "Feega Layout",system-ui,sans-serif'
      f.onload = () => { if (s.slotId === 0) setTimeout(layers, 150); wireFrame(f); setTimeout(() => { tellPage(f, { type: 'feega:freeze' }); tellPage(f, { type: 'feega:height-ask' }) }, FREEZE_AFTER_MS) }
      p.append(f, note, shield(s.slotId)); world.append(p); all.set(s.slotId, e = { p, f, note }); sync()
    }
  }
  placeWorld(list.filter(s => seen.has(s.slotId)))
  for (const [k, e] of all) { if (k !== PLAY_SLOT && !seen.has(k)) { e.p.style.visibility = 'hidden' } }
  if (!pending) { pending = true; queueMicrotask(pump) }
}
const SLACK_PX = 1.5
const moved = (was, now, z) => was === undefined || Math.abs(now - was) > SLACK_PX / z
function placeWorld(slots) {
  if (!slots.length) return
  const [ax, ay, aw] = slots[0].rect, { l: cx, t: cy, w: cw, h: ch } = stage, z = aw / W[slots[0].slotId]
  const size = `${cx},${cy},${cw},${ch}`
  if (sheet.size !== size) { sheet.size = size; sheet.style.width = cw + 'px'; sheet.style.height = ch + 'px'; sheet.style.transform = `translate(${cx}px,${cy}px)` }
  const panelKey = `${size}|${panels.map(p => p.join(',')).join(';')}`
  if (sheet.panelKey !== panelKey) { sheet.panelKey = panelKey; const cut = panelHoles(cx, cy, cw, ch); if (sheet.cut !== cut) { sheet.cut = cut; sheet.style.clipPath = cut } }
  const at = `translate3d(${ax - cx}px,${ay - cy}px,0) scale(${z})`
  if (camera !== at) {
    if (camera) { noteMove() }
    camera = at
    world.style.transform = at
  }
  if (z !== lastZoom) { lastZoom = z; holds.seen(z) }
  for (const s of slots) {
    const e = all.get(s.slotId), [x, y, pw, ph] = s.rect
    const [sx, sy, sw, sh] = s.clip, l = Math.max(x, sx), t = Math.max(y, sy), r = Math.min(x + pw, sx + sw), b = Math.min(y + ph, sy + sh)
    const show = s.visible && r > l && b > t
    if (e.shown !== show) { e.shown = show; e.p.style.visibility = show ? '' : 'hidden' }
    const left = (x - ax) / z, top = (y - ay) / z, width = W[s.slotId], height = ph / z
    if (moved(e.left, left, z) || moved(e.top, top, z)) { e.left = left; e.top = top; e.p.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)` }
    if (moved(e.height, height, z)) { e.height = height; e.p.style.width = width + 'px'; e.p.style.height = Math.round(height) + 'px' }
  }
}
let dotSize = 0
function placeDots(x, y, z, l, t, w, h) {
  const size = Math.max(8, z)
  if (!dots.style.position) dots.style.cssText = 'position:absolute;overflow:hidden;border-radius:24px'
  if (dots.style.display) dots.style.display = ''
  if (size !== dotSize) {
    dotSize = size
    dots.firstChild.style.cssText = `position:absolute;left:0;top:0;right:${-size}px;bottom:${-size}px;will-change:transform;background:radial-gradient(circle,#3a3a3a 1px,transparent 1.2px) 0 0/${size}px ${size}px`
  }
  const box = `${l},${t},${w},${h}`
  if (dots.box !== box) { dots.box = box; dots.style.left = l + 'px'; dots.style.top = t + 'px'; dots.style.width = w + 'px'; dots.style.height = h + 'px' }
  const cutKey = `${box}|${panels.map(p => p.join(',')).join(';')}`
  if (dots.cutKey !== cutKey) { dots.cutKey = cutKey; dots.style.clipPath = panelHoles(l, t, w, h) || 'none' }
  const shift = (v) => ((v % size) + size) % size - size
  dots.firstChild.style.transform = `translate3d(${shift(x - l - z / 2)}px,${shift(y - t - z / 2)}px,0)`
}
const FREEZE_AFTER_MS = 1500
const tellPage = (f, message) => f.contentWindow?.postMessage(message, '*')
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
function zoomAt(by, x, y) { if (zoomable(x, y)) { noteMove(); say(['zoom', by, x, y].join('\t')) } }
function panBy(dx, dy) { if (dx || dy) { noteMove(); say(['pan', dx, dy].join('\t')) } }
function wheelMultiplier(e) { return e.deltaMode === 1 ? 24 : e.deltaMode === 2 ? (innerHeight || 600) : 1 }
function queueWheel(dx, dy, by, x, y) {
  wheelPanX += dx; wheelPanY += dy
  if (by !== 1) { wheelZoom *= by; wheelAt = [x, y] }
  if (!wheelRaf) wheelRaf = requestAnimationFrame(flushWheel)
}
function flushWheel() {
  wheelRaf = 0
  const dx = wheelPanX, dy = wheelPanY, by = wheelZoom, at = wheelAt
  wheelPanX = 0; wheelPanY = 0; wheelZoom = 1; wheelAt = null
  if (!dx && !dy && by === 1) return
  noteMove()
  if (dx || dy) say(['pan', dx, dy].join('\t'))
  if (by !== 1 && at) say(['zoom', by, at[0], at[1]].join('\t'))
}
function handleWheel(e, x, y) {
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault(); e.stopImmediatePropagation()
    if (zoomable(x, y)) queueWheel(0, 0, wheelFactor(e), x, y)
    return
  }
  if (play.active || !zoomable(x, y)) return
  e.preventDefault(); e.stopImmediatePropagation()
  const mult = wheelMultiplier(e)
  queueWheel(-e.deltaX * mult, -e.deltaY * mult, 1, x, y)
}
function onWheel(e) { handleWheel(e, e.clientX, e.clientY) }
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
  if (action === 'fit') { noteMove(); say('fit'); return }
  if (play.active) return
  const x = stage.l + stage.w / 2, y = stage.t + stage.h / 2
  noteMove(); say(['zoom', action, x, y].join('\t'))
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
    const [x, y] = topOf(f, e.clientX, e.clientY)
    handleWheel(e, x, y)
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
addEventListener('message', event => {
  const data = event.data
  if (!data || typeof data !== 'object') return
  if (data.type === 'feega:inspect:result') {
    const job = inspections.get(data.id)
    if (!job) return
    inspections.delete(data.id)
    clearTimeout(job.timer)
    const result = data.result ?? null
    job.done(result)
    return
  }
  if (data.type === 'feega:source-map:ready') {
    const slot = slotOf(event.source)
    if (slot === null) return
    if (slot === PLAY_SLOT) { trackPlay(data.path ?? '/'); return }
    return
  }
  if (data.type === 'feega:location' && play.entry && event.source === play.entry.f.contentWindow) {
    trackPlay(data.path ?? '/')
    return
  }
  if (data.type === 'feega:key') {
    if (data.key === 'Escape' && play.active) {
      if (play.full) setPlayFull(false)
      else sayPage(['stop'])
      return
    }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: data.key, code: data.code, shiftKey: Boolean(data.shiftKey), metaKey: Boolean(data.metaKey), ctrlKey: Boolean(data.ctrlKey), bubbles: true, cancelable: true }))
  }
})
addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !play.active) return
  event.preventDefault()
  event.stopImmediatePropagation()
  if (play.full) setPlayFull(false)
  else sayPage(['stop'])
}, { capture: true })
document.addEventListener('fullscreenchange', () => { if (play.full && !document.fullscreenElement) setPlayFull(false) })
addEventListener('wheel', onWheel, { passive: false, capture: true })
addEventListener('gesturestart', gestureStart, { capture: true, passive: false })
addEventListener('gesturechange', e => gestureChange(e, e.clientX ?? 0, e.clientY ?? 0), { capture: true, passive: false })
addEventListener('gestureend', gestureEnd, { capture: true, passive: false })
addEventListener('keydown', onKey, { capture: true })
pinchOn(document, e => ({ x: e.clientX, y: e.clientY }))
