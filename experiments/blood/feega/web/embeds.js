// Page host: puts one live page in each device and carries text between the pages and the Blood app.
const W = { 0: 1440, 1: 393, 2: 820, 3: 1920 }
const box = document.createElement('div')
box.style.cssText = 'position:absolute;inset:0;pointer-events:none'
document.getElementById('labels').after(box)
const dots = document.createElement('div'); box.append(dots)
const all = new Map(); let route = '', lastApp = '', live = false, last = '', ids = 0, pending = false
const enc = new TextEncoder(), dec = new TextDecoder(), clean = s => String(s).replace(/[\t\n]+/g, ' ').trim()
const B = () => globalThis.blood
const engine = () => globalThis.feegaEngine ?? { linked: false, url: '', route: '/' }
function pageSrc() {
  const e = engine()
  if (!e.linked || !e.url) return ''
  try { return new URL(route || e.route || '/', e.url).href } catch { return '' }
}
function sync() {
  const e = engine()
  if (e.route && e.route !== lastApp) { lastApp = e.route; route = e.route }
  const src = pageSrc()
  for (const [, one] of all) {
    one.note.style.display = src ? 'none' : 'flex'
    one.f.style.display = src ? 'block' : 'none'
    if (src) { if (one.f.getAttribute('src') !== src) one.f.src = src } else if (one.f.hasAttribute('src')) one.f.removeAttribute('src')
  }
}
addEventListener('feega-engine', sync)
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
function pump() { pending = false; const t = ask(), i = t.indexOf('|'); live = t.slice(0, i) === 'true'; box.classList.toggle('live', live); const j = t.indexOf('|', i + 1); if (j > 0) { const seq = t.slice(i + 1, j); if (seq !== last) { last = seq; handle(t.slice(j + 1)) } } }
globalThis.placeSurfaces = list => {
  const seen = new Set()
  for (const s of list) {
    if (s.slotId === 100) { const [x, y, z] = s.rect, [l, t, w, h] = s.clip; dots.style.cssText = `position:absolute;left:${l}px;top:${t}px;width:${w}px;height:${h}px;background:radial-gradient(circle,#3a3a3a 1px,transparent 1.2px) ${x - l - z / 2}px ${y - t - z / 2}px/${z}px ${z}px;border-radius:24px`; continue }
    seen.add(s.slotId); let e = all.get(s.slotId)
    if (!e) {
      const w = document.createElement('div'), f = document.createElement('iframe'), note = document.createElement('div')
      w.className = 'page'; w.style.cssText = 'position:absolute;left:0;top:0'
      f.title = 'Live page'; f.tabIndex = -1; f.style.cssText = 'display:none;border:0'
      note.textContent = 'engine not connected'
      note.style.cssText = 'position:absolute;inset:0;display:none;align-items:center;justify-content:center;color:#6f6c66;font:13px "Feega Layout",system-ui,sans-serif'
      f.onload = () => { if (s.slotId === 0) setTimeout(layers, 150) }
      w.append(f, note); box.append(w); all.set(s.slotId, e = { w, f, note }); sync()
    }
    const [x, y, pw, ph] = s.rect, [cx, cy, cw, ch] = s.clip, l = Math.max(x, cx), t = Math.max(y, cy), r = Math.min(x + pw, cx + cw), b = Math.min(y + ph, cy + ch), z = pw / W[s.slotId]
    const show = s.visible && r > l && b > t; e.w.style.visibility = show ? '' : 'hidden'; if (!show) continue
    // Moving with transforms keeps the page's own layout and raster.
    e.w.style.width = r - l + 'px'; e.w.style.height = b - t + 'px'; e.w.style.transform = `translate(${l}px,${t}px)`
    if (e.h !== ph / z) { e.f.style.width = W[s.slotId] + 'px'; e.f.style.height = ph / z + 'px'; e.h = ph / z }
    e.f.style.transform = `translate(${x - l}px,${y - t}px) scale(${z})`
  }
  // A device outside the canvas keeps its page, hidden.
  for (const [k, e] of all) if (!seen.has(k)) e.w.style.visibility = 'hidden'
  if (!pending) { pending = true; queueMicrotask(pump) }
}
// Browsers send trackpad pinch as ctrl+wheel; the canvas zooms instead of the page.
addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); e.stopImmediatePropagation(); say(['zoom', Math.min(1.25, Math.max(0.8, Math.exp(-e.deltaY * 0.01))), e.clientX, e.clientY].join('\t')) }, { passive: false, capture: true })
