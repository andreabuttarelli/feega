const W = { 0: 1440, 1: 390, 2: 768, 3: 1920 }
const PANEL_FIRST = 200, PANEL_LAST = 299, DOCK_HOLE = 299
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
const sayQueue = []; let sayTimer = 0
let toolWanted = 'navigate'
let pageStateWanted = 'default'
const all = new Map(), pageHeights = new Map(); let route = '', lastApp = '', live = false, last = '', ids = 0, pending = false
const enc = new TextEncoder(), dec = new TextDecoder(), clean = s => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const B = () => globalThis.blood
const engine = () => globalThis.feegaEngine ?? { linked: false, url: '', route: '/' }
const inspections = new Map()
let inspectSeq = 0
let inspectBySelector = new Map()
let captureSeq = 0
const captures = new Map()
const appInfo = { themes: [], breakpoints: { direction: 'mobile-first', points: [] }, url: '', project: '', styling: 'css', route: '/' }
let themeWanted = 'device', themeNameWanted = ''
let appAsked = false
let snapEl = null
let pendingPreview = null
let hoverWant = null, hoverRaf = 0, hoverBusy = false, hoverSlot = -1, hoverShown = false
const play = { active: false, entry: null, paths: [], index: 0, current: '', full: false, last: null, close: null }
function pageSrc() {
  const e = engine()
  if (!e.linked || !e.url) return ''
  const path = ('/' + String(route || e.route || '/')).replace(/^\/+/, '/')
  try { return new URL(path, e.url).href } catch { return '' }
}
function shield(slot) {
  const d = document.createElement('div')
  d.className = 'shield'
  d.dataset.slot = String(slot)
  d.style.cssText = `position:absolute;inset:0;pointer-events:${toolWanted === 'interact' ? 'none' : 'auto'};touch-action:none`
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel']) {
    d.addEventListener(type, e => { e.preventDefault(); document.getElementById('surface').dispatchEvent(new e.constructor(type, e)) }, { passive: false })
  }
  d.addEventListener('pointermove', e => aimHover(slot, e))
  d.addEventListener('pointerleave', clearHover)
  d.addEventListener('contextmenu', e => {
    e.preventDefault()
    const pt = pagePointIn(slot, e)
    const lx = e.clientX - stage.l, ly = e.clientY - stage.t
    if (!pt) { sayViews([`structure_open\t${slot}\t${lx}\t${ly}`]); return }
    inspectAt(slot, pt.x, pt.y, result => {
      if (result) emitPick(slot, result)
      sayViews([`structure_open\t${slot}\t${lx}\t${ly}`])
    })
  })
  return d
}
function showShields() {
  for (const one of all.values()) {
    const sh = one.p?.querySelector?.('.shield')
    if (sh) sh.style.pointerEvents = toolWanted === 'interact' ? 'none' : 'auto'
  }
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
  wantStill(slot)
  say(`engine\nheight\t${slot}\t${h}`)
}
addEventListener('message', hearHeight)
const STILL_SCALE = 0.5, STILL_MAX_HEIGHT = 30000, STILL_REST_MS = 200, STILL_STALE_MS = 15000
const STILL_TIMEOUT_MS = 30000, STILL_FIT = 0.05
const stillQueue = new Set()
let stillBusy = false, stillTimer = 0
function wantStill(slot) { stillQueue.add(slot); nextStill() }
function nextStill() {
  if (stillBusy || stillTimer) return
  const slot = stillQueue.values().next().value
  if (slot === undefined) return
  stillQueue.delete(slot)
  if (!all.get(slot)?.f?.getAttribute('src')) { nextStill(); return }
  stillBusy = true
  const id = ++captureSeq
  const timer = setTimeout(() => { captures.delete(id); stillDone() }, STILL_TIMEOUT_MS)
  captures.set(id, { slot, timer, still: true })
  postSlot(slot, { type: 'feega:capture', id, full: true, scale: STILL_SCALE, maxHeight: STILL_MAX_HEIGHT })
}
function stillDone() { stillBusy = false; nextStill() }
function keepStill(slot, data) {
  const e = all.get(slot)
  if (!e || !data.png) { stillDone(); return }
  if (!e.still) {
    e.still = document.createElement('img')
    e.still.alt = ''
    e.still.style.cssText = 'position:absolute;left:0;top:0;width:100%;visibility:hidden;pointer-events:none'
    e.f.after(e.still)
  }
  e.still.src = data.png.startsWith('data:') ? data.png : `data:image/png;base64,${data.png}`
  e.stillHeight = data.height
  e.stillAt = performance.now()
  e.still.decode().catch(() => {}).then(stillDone)
}
function showStills(on) {
  for (const e of all.values()) {
    if (!e.still) continue
    const use = on && Math.abs(e.stillHeight - e.height) <= e.height * STILL_FIT
    if (e.stilled === use) continue
    e.stilled = use
    e.still.style.visibility = use ? '' : 'hidden'
    e.f.style.visibility = use ? 'hidden' : ''
  }
}
function stillsRest() {
  stillTimer = 0
  showStills(false)
  for (const [slot, e] of all) { if (slot !== PLAY_SLOT && e.shown && !(performance.now() - e.stillAt < STILL_STALE_MS)) stillQueue.add(slot) }
  nextStill()
}
function noteMove() {
  showStills(true)
  clearTimeout(stillTimer)
  stillTimer = setTimeout(stillsRest, STILL_REST_MS)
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
    if (!on || slot === PLAY_SLOT || !one.f?.getAttribute('src') || resting.has(one.f)) continue
    resting.add(one.f)
    tellPage(one.f, { type: 'feega:rest', on: true })
  }
  if (on) return
  for (const f of resting) tellPage(f, { type: 'feega:rest', on: false })
  resting.clear()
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
function buffer(n, fn) {
  const blood = B()
  if (!blood) return undefined
  const { e } = blood, p = e.blood_alloc(n, 16) >>> 0
  try { return fn(p, new Uint8Array(e.memory.buffer, p, n)) } finally { e.blood_free(p, n) }
}
function flushSay() {
  sayTimer = 0
  if (!B()) { sayTimer = setTimeout(flushSay, 16); return }
  while (sayQueue.length > 0) {
    const t = sayQueue.shift(), b = enc.encode(t)
    buffer(b.length, (p, m) => { m.set(b); B().e.host_say(B().handle, p, b.length) })
    B().wake()
  }
}
function say(t) {
  if (!B()) { sayQueue.push(t); if (!sayTimer) sayTimer = setTimeout(flushSay, 16); return }
  const b = enc.encode(t); buffer(b.length, (p, m) => { m.set(b); B().e.host_say(B().handle, p, b.length) }); B().wake()
}
function sayPage(rows) { say(['page', ...rows].join('\n')) }
function sayViews(rows) { say(['views', ...rows].join('\n')) }
function ask() { return buffer(65536, p => { const n = B().e.host_ask(B().handle, p, 65536) >>> 0; return dec.decode(new Uint8Array(B().e.memory.buffer, p, n)) }) }
const frameSameOrigin = f => {
  try { const src = f?.getAttribute?.('src') || ''; return !!src && new URL(src, location.href).origin === location.origin } catch { return false }
}
const doc = s => { const one = all.get(s); if (!one || !frameSameOrigin(one.f)) return null; try { return one.f.contentDocument } catch { return null } }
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
globalThis.feegaPick = (slot, result) => {
  emitPick(slot, result)
  if (result) dispatchEvent(new CustomEvent('feega-native-pick', { detail: { slot, pick: result } }))
}
const nativePages = () => globalThis.feegaStandIns ?? new Map()
function atStyle(slot, x, y) {
  inspectAt(slot, x, y, result => emitPick(slot, result))
}
function pagePointIn(slot, event) {
  const one = all.get(slot)
  if (!one) return null
  const rect = one.p.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  const styleW = W[slot] || 1440
  const x = (event.clientX - rect.left) * styleW / rect.width
  const y = (event.clientY - rect.top) * styleW / rect.width
  if (x < 0 || y < 0 || x > styleW || y > styleW * (rect.height / rect.width)) return null
  return { x, y }
}
function postSlot(slot, message) {
  const frame = all.get(slot)?.f ?? nativePages().get(slot)
  try { frame?.contentWindow?.postMessage(message, '*') } catch {}
}
function postAll(message) {
  for (const frame of nativePages().values()) frame.contentWindow.postMessage(message)
  for (const [slot, one] of all) {
    if (slot === PLAY_SLOT || !one.f?.getAttribute('src')) continue
    try { one.f.contentWindow?.postMessage(message, '*') } catch {}
  }
}
function slotOfSource(source) {
  for (const [slot, one] of all) { if (one.f?.contentWindow === source) return slot }
  return null
}
function editTextAt(slot, x, y, blocks) {
  sayViews([`editing	${slot}`])
  postSlot(slot, { type: 'feega:text:edit', x, y, blocks })
}
function captureSlot(slot, full) {
  const id = ++captureSeq
  const timer = setTimeout(() => { captures.delete(id); sayViews(['snapshot	failed']) }, 20000)
  captures.set(id, { slot, timer })
  postSlot(slot, { type: 'feega:capture', id, ...(full ? { full: true, scale: 1, maxHeight: 15000 } : {}) })
}
function showSnap(png, slot) {
  if (snapEl) snapEl.remove()
  if (!png) { sayViews(['snapshot	empty']); return }
  const one = all.get(slot ?? 0)
  if (!one) { sayViews(['snapshot	empty']); return }
  const img = document.createElement('img')
  img.src = png.startsWith('data:') ? png : `data:image/png;base64,${png}`
  img.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;background:#111;pointer-events:auto;cursor:pointer;z-index:5'
  img.addEventListener('click', () => { snapEl?.remove(); snapEl = null })
  one.p.append(img)
  snapEl = img
  sayViews(['snapshot	ok'])
}
function themeApplies(scheme, name) {
  const themes = appInfo.themes ?? []
  const waysOf = t => [t.apply, ...(t.also ?? [])].filter(Boolean)
  const all = themes.flatMap(waysOf)
  const darkThemes = themes.filter(t => /dark/i.test(t.name))
  if (name) {
    const found = themes.find(t => t.name === name)
    return { themes: all, active: found ? found.apply : null, also: found ? (found.also ?? []) : [] }
  }
  if (scheme === 'light') return { themes: all, active: { kind: 'media', target: 'html', value: 'light' }, also: [] }
  if (scheme === 'dark') {
    const ways = darkThemes.flatMap(waysOf).filter(a => a.kind !== 'media')
    return { themes: all, active: { kind: 'media', target: 'html', value: 'dark' }, also: ways }
  }
  return { themes: all, active: null, also: [] }
}
function applyCanvasTheme() {
  const { themes, active, also } = themeApplies(themeWanted, themeNameWanted)
  postAll({ type: 'feega:theme', themes, active, also })
}
function reloadFrames() {
  const src = pageSrc()
  if (!src) { sayViews(['live	engine not connected']); return }
  for (const [slot, one] of all) {
    if (slot === PLAY_SLOT) continue
    one.f.src = src
  }
  sayViews(['live	reloading'])
}
function canvasOp(m) {
  const op = m.op, v = m.value ?? '', slot = Number.isFinite(+m.slot) ? +m.slot : 0
  if (op === 'page-state') { pageStateWanted = v || 'default'; if (pageStateWanted !== 'not-found') postAll({ type: 'feega:page-state', state: pageStateWanted }); return }
  if (op === 'theme') { themeWanted = v || 'device'; themeNameWanted = m.name ?? ''; applyCanvasTheme(); return }
  if (op === 'force') { postSlot(slot, { type: 'feega:force', source: m.source ?? '', state: m.state ?? 'default' }); return }
  if (op === 'reload') { reloadFrames(); return }
  if (op === 'open-browser') { const src = pageSrc(); if (src) globalThis.open?.(src, '_blank', 'noopener'); return }
  if (op === 'snapshot') { captureSlot(slot, m.full === true); return }
  if (op === 'text-edit') { editTextAt(slot, +m.x || 0, +m.y || 0, m.blocks === true); return }
  if (op === 'text-end') { postAll({ type: 'feega:text:end' }); return }
  if (op === 'text-restore') { postAll({ type: 'feega:text:restore', source: m.source ?? '' }); return }
  if (op === 'preview') { postSlot(slot, { type: 'feega:preview', source: m.source ?? '', style: m.style ?? {}, inner: m.inner, state: m.state }); return }
  if (op === 'preview-clear') { postSlot(slot, { type: 'feega:preview:clear', source: m.source ?? '', state: m.state }); return }
  if (op === 'preview-clear-all') { postAll({ type: 'feega:preview:clear-all' }); return }
  if (op === 'hide') { postSlot(slot, { type: 'feega:hide', source: m.source ?? '', hidden: m.hidden === true }); return }
  if (op === 'mode') {
    toolWanted = v || 'navigate'
    showShields()
    postAll({ type: 'feega:mode', mode: toolWanted })
    return
  }
  if (op === 'copy') {
    const text = String(m.value ?? '')
    const done = () => sayViews(['notice\tCopied'])
    try { navigator.clipboard?.writeText(text).then(done, () => sayViews(['notice\tCopy failed'])) } catch { sayViews(['notice\tCopy failed']) }
    return
  }
  if (op === 'record') { postSlot(slot, { type: 'feega:record', on: m.on === true }); return }
  if (op === 'scroll') { postSlot(slot, { type: 'feega:scroll', dx: +m.dx || 0, dy: +m.dy || 0 }); return }
  if (op === 'reveal') { postSlot(slot, { type: 'feega:reveal', source: m.source ?? '', index: +m.index || 0 }); return }
  if (op === 'track') { postSlot(slot, { type: 'feega:track', slot: m.trackSlot ?? 'selection', source: m.source || null, index: +m.index || 0 }); return }
  if (op === 'variant-new') { globalThis.feegaSend?.(JSON.stringify({ kind: 'page-variant-new', name: m.name ?? 'Variant A', route: route || '/' })); return }
  if (op === 'variant-use') { globalThis.feegaSend?.(JSON.stringify({ kind: 'page-variant-use', id: m.id || null })); return }
  if (op === 'variant-apply') { globalThis.feegaSend?.(JSON.stringify({ kind: 'page-variant-apply', id: m.id ?? '' })); return }
  if (op === 'variant-discard') { globalThis.feegaSend?.(JSON.stringify({ kind: 'page-variant-discard', id: m.id ?? '' })); return }
  if (op === 'variant-share') { globalThis.feegaSend?.(JSON.stringify({ kind: 'page-variant-share', id: m.id ?? '', shared: m.shared === true })); return }
  if (op === 'variant-to-page') { globalThis.feegaSend?.(JSON.stringify({ kind: 'page-variant-to-page', id: m.id ?? '', route: m.path ?? '/' })); return }
  if (op === 'preview-apply' || op === 'preview-element' || op === 'preview-mute') {
    if (!pendingPreview) return
    if (op === 'preview-mute') globalThis.feegaSend?.(JSON.stringify({ kind: 'setting', key: 'feegaInspect.previewUnknown', value: false }))
    const held = pendingPreview
    const apply = held.kind === 'props-preview' ? 'apply-props' : 'edit'
    let ask = held.ask
    if (op === 'preview-element' && apply === 'edit') ask = { ...ask, scope: 'element' }
    globalThis.feegaSend?.(JSON.stringify(apply === 'props-preview' ? { kind: apply, ask, gate: 'apply' } : { kind: apply, ask, gate: 'apply' }))
    pendingPreview = null
    sayViews(['preview_clear'])
    return
  }
  if (op === 'preview-cancel') {
    postAll({ type: 'feega:preview:clear-all' })
    pendingPreview = null
    sayViews(['preview_clear'])
    return
  }
  if (op === 'devices') {
    for (const part of String(m.value ?? '').split(';')) {
      const [s0, w0] = part.split(':')
      const id = Number(s0), w = Number(w0)
      if (Number.isFinite(id) && W[id] !== undefined && w > 0) W[id] = w
    }
    return
  }
  if (op === 'ask-review') { globalThis.feegaSend?.(JSON.stringify({ kind: 'ai-send', text: 'Review this page and point out what should be fixed: ' + (route || '/'), context: null, images: [] })); return }
  if (op === 'move-probe') {
    const from = m.from; const px = Number(m.x) || 0, py = Number(m.y) || 0
    const useSlot = Number.isFinite(+m.slot) ? +m.slot : slot
    inspectAt(useSlot, px, py, result => {
      if (!result?.source) return
      const to = `${result.source.file}:${result.source.line}:${result.source.col}`
      if (to === from) return
      const tag = String(result.html ?? '').match(/^<([a-zA-Z][\w-]*)/)?.[1]?.toLowerCase() ?? ''
      const containers = new Set(['div', 'section', 'main', 'header', 'footer', 'nav', 'article', 'aside', 'ul', 'ol', 'form'])
      const base = { route: m.route || route || '/', viewport: W[useSlot] || 1440, selector: '' }
      if (containers.has(tag)) {
        globalThis.feegaSend?.(JSON.stringify({ kind: 'structure', op: 'move-into', at: from, to, ...base }))
        return
      }
      const rect = result.rect ?? { x: 0, y: 0, width: 0, height: 0 }
      const place = py < rect.y + rect.height / 2 ? 'before' : 'after'
      globalThis.feegaSend?.(JSON.stringify({ kind: 'move', from, to, place, ...base }))
    })
    return
  }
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
  const device = W[0] || 1440
  const scale = w / device
  one.w.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px;overflow:hidden;background:#fff;pointer-events:auto;transform:translate(${l}px,${t}px)`
  one.f.style.position = 'absolute'
  one.f.style.left = '0'
  one.f.style.top = '0'
  one.f.style.width = `${device}px`
  one.f.style.height = `${h / scale}px`
  one.f.style.transform = `scale(${scale})`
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
  if (verb === 'page') {
    route = a
    if (snapEl) { snapEl.remove(); snapEl = null }
    const e = globalThis.feegaEngine
    if (e && typeof e === 'object') {
      e.route = a
      dispatchEvent(new CustomEvent('feega-message', { detail: { kind: 'app', url: e.url || '', project: e.name || '', route: a } }))
    }
    dispatchEvent(new Event('feega-engine'))
    sync()
    return
  }
  if (verb === 'send') {
    if (a && (a.includes('"__page"') || a.includes('"__canvas"'))) {
      try {
        const m = JSON.parse(a)
        if (m && m.kind === '__page') { playOp(m.op); return }
        if (m && m.kind === '__canvas') { canvasOp(m); return }
      } catch {}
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
const ARC_STEPS = 6
function holeRing(a, b, c, d, radius) {
  const r = Math.min(radius, (c - a) / 2, (d - b) / 2)
  if (!(r > 0)) return [[a, b], [c, b], [c, d], [a, d]]
  return [[c - r, b + r, -1], [c - r, d - r, 0], [a + r, d - r, 1], [a + r, b + r, 2]].flatMap(([x, y, quarter]) =>
    Array.from({ length: ARC_STEPS + 1 }, (_, i) => {
      const turn = (quarter + i / ARC_STEPS) * Math.PI / 2
      return [x + r * Math.cos(turn), y + r * Math.sin(turn)]
    }))
}
function panelHoles(l, t, w, h) {
  const home = '0px 0px'
  const pts = [home, `${w}px 0px`, `${w}px ${h}px`, `0px ${h}px`, home]
  let cut = false
  for (const [px, py, pw, ph, radius] of panels) {
    const x0 = Math.max(px, l), y0 = Math.max(py, t), x1 = Math.min(px + pw, l + w), y1 = Math.min(py + ph, t + h)
    if (x1 - x0 < 0.5 || y1 - y0 < 0.5) continue
    const ring = holeRing(x0 - l, y0 - t, x1 - l, y1 - t, radius).map(([x, y]) => `${x}px ${y}px`)
    pts.push(...ring, ring[0], home)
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
    if (w > 0 && h > 0) panels.push([x, y, w, h, s.slotId === DOCK_HOLE ? h / 2 : 0])
  }
  for (let i = 0; i < panels.length; i++) {
    for (let j = i + 1; j < panels.length; j++) {
      const [ax, ay, aw, ah] = panels[i], [bx, by, bw, bh] = panels[j]
      if (ax >= bx + bw || bx >= ax + aw || ay >= by + bh || by >= ay + ah) continue
      const x = Math.min(ax, bx), y = Math.min(ay, by)
      panels[i] = [x, y, Math.max(ax + aw, bx + bw) - x, Math.max(ay + ah, by + bh) - y, 0]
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
      f.onload = () => { if (s.slotId === 0) setTimeout(layers, 150); wireFrame(f); setTimeout(() => { tellPage(f, { type: 'feega:freeze' }); tellPage(f, { type: 'feega:height-ask' }); wantStill(s.slotId) }, FREEZE_AFTER_MS) }
      p.append(f, note, shield(s.slotId)); world.append(p); all.set(s.slotId, e = { p, f, note }); sync()
    }
  }
  placeWorld(list.filter(s => seen.has(s.slotId)))
  for (const [k, e] of all) { if (k !== PLAY_SLOT && !seen.has(k)) { e.shown = false; e.p.style.visibility = 'hidden' } }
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
    if (moved(e.left, left, z) || moved(e.top, top, z)) { e.left = left; e.top = top; e.p.style.left = Math.round(left) + 'px'; e.p.style.top = Math.round(top) + 'px' }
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
globalThis.feegaUncovered = zoomable
const wheelFactor = e => Math.exp(-e.deltaY * 0.01)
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
  if (!frameSameOrigin(f)) return
  let doc = null, win = null
  try { doc = f.contentDocument; win = f.contentWindow } catch { return }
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
    if (job) {
      inspections.delete(data.id)
      clearTimeout(job.timer)
      const result = data.result ?? null
      job.done(result)
      return
    }
    const sel = inspectBySelector.get(data.id)
    if (sel) { inspectBySelector.delete(data.id); sel.done(data.result ?? null); return }
    return
  }
  if (data.type === 'feega:captured') {
    const job = captures.get(data.id)
    if (!job) return
    captures.delete(data.id)
    clearTimeout(job.timer)
    if (job.still) { keepStill(job.slot, data); return }
    if (data.error) { sayViews(['snapshot\tfailed']); return }
    showSnap(data.png ?? '', job.slot)
    return
  }
  if (data.type === 'feega:text:done') {
    const slot = slotOfSource(event.source)
    sayViews(['editing\t'])
    globalThis.feegaSend?.(JSON.stringify({ kind: 'edit', ask: { at: data.source, prop: 'text', value: data.text, was: data.was, route: route || '/', viewport: W[slot] || 1440, instance: 0, selector: `[data-feega-src="${String(data.source).replace(/"/g, '\\"')}"]` } }))
    return
  }
  if (data.type === 'feega:text:cancel' || data.type === 'feega:text:end') {
    sayViews(['editing\t'])
    return
  }
  if (data.type === 'feega:text:remove') {
    sayViews(['editing\t'])
    globalThis.feegaSend?.(JSON.stringify({ kind: 'structure', op: 'delete', at: data.source, route: route || '/', viewport: 1440, instance: 0 }))
    return
  }
  if (data.type === 'feega:painted' || data.type === 'feega:source-map:ready') {
    if (data.type === 'feega:painted') sayViews(['live\t'])
  }
  if (data.type === 'feega:palette:result') {
    const rows = ['missing_reset']
    for (const miss of data.missing ?? []) { if (miss?.family) rows.push(`missing\t${clean(miss.family)}`) }
    sayViews(rows)
    return
  }
  if (data.type === 'feega:source-map:ready') {
    const slot = slotOf(event.source)
    if (slot === null) return
    if (slot === PLAY_SLOT) { trackPlay(data.path ?? '/'); return }
    applyCanvasTheme()
    postSlot(slot, { type: 'feega:mode', mode: toolWanted })
    if (pageStateWanted !== 'default' && pageStateWanted !== 'not-found') postSlot(slot, { type: 'feega:page-state', state: pageStateWanted })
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
document.getElementById('surface').addEventListener('dblclick', e => {
  if (e.target?.closest?.('#access')) return
  if (!zoomable(e.clientX, e.clientY)) return
  for (const [slot, one] of all) {
    if (slot === PLAY_SLOT || !one.f) continue
    const r = one.p.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) continue
    const pt = pagePointIn(slot, e)
    if (pt) { editTextAt(slot, pt.x, pt.y, false); return }
  }
})


addEventListener('feega-message', event => {
  const m = event.detail
  if (!m || typeof m !== 'object') return
  if (m.kind === 'app') {
    appInfo.themes = Array.isArray(m.themes) ? m.themes : []
    appInfo.breakpoints = m.breakpoints ?? appInfo.breakpoints
    appInfo.url = clean(m.url)
    appInfo.project = clean(m.project)
    appInfo.styling = clean(m.styling)
    appInfo.route = clean(m.route || '/')
    const rows = ['app_reset', `theme_item\tdefault`, `app_route\t${appInfo.route}`, `bp_reset`, `bp_dir\t${clean(appInfo.breakpoints?.direction ?? 'mobile-first')}`]
    for (const theme of appInfo.themes) { if (theme?.name && theme.name !== 'default') rows.push(`theme_item\t${clean(theme.name)}`) }
    for (const point of appInfo.breakpoints?.points ?? []) rows.push(`bp_item\t${clean(point.name)}\t${Number(point.px) || 0}`)
    sayViews(rows)
    setTimeout(applyCanvasTheme, 50)
    if (!appAsked) { appAsked = true; globalThis.feegaSend?.(JSON.stringify({ kind: 'page-variants-list' })) }
    return
  }
  if (m.kind === 'routes') {
    const rows = ['routes_reset']
    for (const r of m.routes ?? []) {
      if (!r || typeof r.route !== 'string') continue
      rows.push(`route_item\t${clean(r.route)}\t${r.dynamic ? '1' : '0'}`)
      for (const ex of [...(r.sourced ?? []), ...(r.examples ?? [])]) {
        if (typeof ex === 'string' && ex) rows.push(`route_example\t${clean(r.route)}\t${clean(ex)}`)
      }
    }
    sayViews(rows)
    return
  }
  if (m.kind === 'page-variants') {
    const view = m.view ?? {}
    const rows = ['variants_reset', `variant_supported\t${view.supported ? '1' : '0'}`, `variant_active\t${clean(view.active ?? '')}`, `variant_refused\t${clean(m.refused ?? '')}`]
    for (const row of view.rows ?? []) rows.push(`variant_item\t${clean(row.id)}\t${clean(row.name)}\t${row.shared ? '1' : '0'}\t${clean(row.url ?? '')}`)
    sayViews(rows)
    return
  }
  if (m.kind === 'peers') {
    const rows = ['peers_reset']
    for (const peer of m.peers ?? []) {
      const view = peer?.view ?? {}
      rows.push(['peer_item', clean(peer?.userId), clean(peer?.name), peer?.cursor ? Number(peer.cursor.x) || 0 : -1, peer?.cursor ? Number(peer.cursor.y) || 0 : -1, clean(peer?.selection ?? ''), clean(view.route ?? ''), clean(view.kind ?? '')].join('\t'))
    }
    sayViews(rows)
    return
  }
  if (m.kind === 'agent-defs') {
    const rows = ['ask_defs_reset']
    for (const agent of m.agents ?? []) { if (agent?.name) rows.push(`ask_def\t${clean(agent.name)}`) }
    sayViews(rows)
    return
  }
  if (m.kind === 'agent-presence') {
    const rows = ['agents_reset']
    for (const agent of m.agents ?? []) rows.push(['agent_item', clean(agent?.userId), clean(agent?.name)].join('\t'))
    sayViews(rows)
    return
  }
  if (m.kind === 'agent-point') {
    const point = m.point ?? {}
    const agent = clean(point.agent || 'agent')
    const label = clean(point.label || '')
    const slot = 0
    const selector = point.selector || (point.file ? `[data-feega-src^="${String(point.file)}:${point.line ? `${point.line}:` : ''}"]` : '')
    if (selector) {
      const id = ++inspectSeq
      const timer = setTimeout(() => inspectBySelector.delete(id), 2000)
      inspectBySelector.set(id, { done: result => { clearTimeout(timer); const r = result?.rect; if (r) sayViews([['agent_point', agent, label, slot, r.x, r.y, r.width, r.height, clean(point.route ?? '')].join('\t')]) } })
      postSlot(slot, { type: 'feega:inspect', id, selector })
    } else {
      sayViews([['agent_point', agent, label, slot, 0, 0, 0, 0, clean(point.route ?? '')].join('\t')])
    }
    return
  }
  if (m.kind === 'preview' || m.kind === 'props-preview') {
    const ask = m.ask ?? null
    const files = (m.files ?? []).map(f => `${clean(f?.path ?? '')}:${Number(f?.line) || 1}`).filter(Boolean)
    pendingPreview = { kind: m.kind, ask }
    const canElement = Boolean(ask && ask.prop && ask.prop !== 'text' && ask.prop !== 'class')
    sayViews(['preview_clear', ['preview', clean(m.reason ?? ''), clean(m.by?.name ?? ''), files.join(', '), canElement ? '1' : '0'].join('\t')])
    return
  }
  if (m.kind === 'edited') {
    pendingPreview = null
    sayViews(['preview_clear'])
    return
  }
  if (m.kind === 'files-changed') {
    sayViews([`live\t${(m.files ?? []).length} files changed`])
    return
  }
  if (m.kind === 'tree-activity') {
    const a = m.activity ?? {}
    sayViews([['activity', clean(a.what ?? ''), clean(a.file ?? ''), a.done ? '1' : '0'].join('\t')])
    return
  }
  if (m.kind === 'server') {
    sayViews([`dev\t${clean(m.state)}\t${clean(m.info?.url ?? '')}`])
    sayViews([`live\t`])
    return
  }
  if (m.kind === 'reload') {
    for (const [slot, one] of all) {
      if (slot === PLAY_SLOT) continue
      try { one.f?.contentWindow?.location?.reload?.() } catch { if (one.f) one.f.src = one.f.src }
    }
  }
})
