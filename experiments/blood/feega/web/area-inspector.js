const INSPECT = 'feega:inspect'
const INSPECT_RESULT = 'feega:inspect:result'
const PALETTE = 'feega:palette'
const PALETTE_RESULT = 'feega:palette:result'
const READY = 'feega:source-map:ready'
const INSPECT_TIMEOUT_MS = 4000
const REFRESH_DELAY_MS = 450
const CLICK_SLOP_PX = 6
const PAGE_SOURCE = '(page):0:0'
const HTML_SOURCE = '(html):0:0'
const WIDTH_SLOT = { 1440: 0, 393: 1, 820: 2, 1920: 3 }
const EDITABLE_ATTR = /^(data-[\w-]+|src|srcset|sizes|alt|title|aria-label|placeholder|poster|--[\w-]+)$/
const COLOUR_KEYS = new Set(['color', 'background-color', 'border-top-color', 'outline-color', 'fill', 'stroke'])
const DESIGN_KEYS = [
  'display', 'position', 'width', 'height', 'width-mode', 'height-mode',
  'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'gap', 'flex-direction', 'justify-content', 'align-items', 'grid-template-columns',
  'color', 'background-color', 'background-image', 'background-size', 'background-repeat', 'background-position', 'background-clip', '-webkit-background-clip', 'opacity',
  'border-top-width', 'border-top-style', 'border-top-color', 'border-radius',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius', 'box-shadow',
  'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-align', 'text-transform', 'text-shadow',
  'top', 'right', 'bottom', 'left', 'z-index', 'overflow-x', 'overflow-y',
  'min-width', 'max-width', 'min-height', 'max-height', 'aspect-ratio', 'object-fit', 'object-position',
  'grid-template-rows', 'row-gap', 'column-gap', 'grid-column', 'grid-row',
  'flex-grow', 'flex-shrink', 'flex-basis', 'align-self', 'order',
  'border-right-width', 'border-bottom-width', 'border-left-width',
  'outline-width', 'outline-style', 'outline-color', 'outline-offset',
  'mix-blend-mode', 'filter', 'backdrop-filter', 'translate', 'rotate', 'scale',
  'transition-property', 'transition-duration', 'transition-timing-function', 'cursor',
  'text-decoration-line', 'text-overflow', 'white-space', '-webkit-line-clamp', 'word-break',
  'list-style-type', 'list-style-position', 'fill', 'stroke', 'stroke-width'
]
const HIDDEN_STYLE_KEYS = new Set(['width-mode', 'height-mode'])

const bridge = {
  styling: 'css',
  palette: { document: [], tokens: [], fonts: [], missing: [] },
  pick: null,
  slot: 0,
  source: null,
  instance: 0,
  classes: null,
  framer: null,
  model: null,
  lastClick: null,
  nextId: 0,
  pending: new Map(),
  down: null,
  refreshTimer: 0,
  wired: ''
}

const clean = (v) => String(v ?? '').replace(/[\t\n\r]+/g, ' ').trim()
const f = (v) => { const s = clean(v); return s === '' ? '~' : s }
const say = (rows) => globalThis.feegaSay?.('inspector', rows)
const sayHead = (head) => globalThis.feegaSay?.(head, [])
const send = (msg) => globalThis.feegaSend?.(JSON.stringify(msg))

function colourOf(css) {
  const t = String(css ?? '').trim().toLowerCase()
  if (!t || t === 'transparent') return ''
  if (t.startsWith('#')) {
    if (t.length === 4) return `#${t[1]}${t[1]}${t[2]}${t[2]}${t[3]}${t[3]}`
    if (t.length === 5) return t[4] === '0' ? '' : `#${t[1]}${t[1]}${t[2]}${t[2]}${t[3]}${t[3]}`
    if (t.length >= 7) return t.slice(0, 7)
  }
  const m = t.match(/^rgba?\(([^)]+)\)$/)
  if (m) {
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number)
    if (p.length >= 4 && p[3] === 0) return ''
    if (p.length >= 3) return `#${p.slice(0, 3).map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('')}`
  }
  return t
}

function normaliseStyle(name, value) {
  if (COLOUR_KEYS.has(name)) return colourOf(value)
  if (name === 'font-family') {
    const first = String(value ?? '').split(',')[0]?.trim().replace(/^["']|["']$/g, '')
    return first || ''
  }
  return String(value ?? '').trim()
}

function frameOf(el) {
  const iframe = el.matches?.('iframe') ? el : el.querySelector?.('iframe')
  return iframe || null
}

function frames() {
  return [...document.querySelectorAll('.page iframe')].map((f) => ({ f, w: f.parentElement }))
}

function slotOf(iframe) {
  const width = parseFloat(iframe?.style?.width || '')
  return WIDTH_SLOT[width] ?? 0
}

function hitFrame(x, y) {
  for (const { f: iframe, w: wrap } of frames()) {
    const r = iframe.getBoundingClientRect()
    const c = wrap?.getBoundingClientRect()
    if (!r.width || !r.height) continue
    const left = c ? Math.max(r.left, c.left) : r.left
    const top = c ? Math.max(r.top, c.top) : r.top
    const right = c ? Math.min(r.right, c.right) : r.right
    const bottom = c ? Math.min(r.bottom, c.bottom) : r.bottom
    if (x < left || x > right || y < top || y > bottom) continue
    const width = parseFloat(iframe.style.width || '') || 1440
    const scale = r.width / width
    if (!scale) continue
    return { iframe, slot: slotOf(iframe), x: (x - r.left) / scale, y: (y - r.top) / scale }
  }
  return null
}

function ask(iframe, query) {
  const id = ++bridge.nextId
  return new Promise((resolve) => {
    const timer = setTimeout(() => { bridge.pending.delete(id); resolve(null) }, INSPECT_TIMEOUT_MS)
    bridge.pending.set(id, (pick) => { clearTimeout(timer); resolve(pick) })
    try { iframe?.contentWindow?.postMessage({ type: INSPECT, id, ...query }, '*') } catch { clearTimeout(timer); bridge.pending.delete(id); resolve(null) }
  })
}

function askPalette(iframe) {
  try { iframe?.contentWindow?.postMessage({ type: PALETTE }, '*') } catch {}
}

function askCurrentPalette() {
  for (const { f: iframe } of frames()) askPalette(iframe)
}

function selectorOf(source) {
  if (source === PAGE_SOURCE) return 'body'
  if (source === HTML_SOURCE) return 'html'
  return `[data-feega-src="${String(source).replace(/"/g, '\\"')}"]`
}

function tagOf(pick) {
  return String(pick?.html ?? '').match(/^<([a-zA-Z][\w-]*)/)?.[1]?.toLowerCase() ?? ''
}

function labelOf(pick, tag) {
  const name = clean(pick?.name)
  if (name) return name
  return tag || 'element'
}

function crumbsOf(pick, label) {
  const parts = (pick?.ancestors ?? []).map((a) => clean(a?.name)).filter(Boolean)
  parts.push(label)
  return parts.join(' › ')
}

function paletteRows(palette) {
  const rows = ['palclear']
  for (const c of palette?.document ?? []) {
    const hex = colourOf(c)
    if (hex) rows.push(`pal\t${f(hex)}`)
  }
  for (const t of palette?.tokens ?? []) {
    const hex = colourOf(t?.value)
    if (hex && t?.name) rows.push(`tok\t${f(t.name)}\t${f(hex)}`)
  }
  for (const font of palette?.fonts ?? []) rows.push(`font\t${f(font)}`)
  return rows
}

function sendPalette() {
  say(paletteRows(bridge.palette))
}

function motionRow() {
  const at = bridge.source
  if (!at) return 'motion\tnone'
  if (bridge.framer) {
    const fr = bridge.framer
    const ms = (v) => (v === null || v === undefined ? '' : String(Math.round(v * 1000)))
    const locks = fr.locks ?? {}
    return ['motion', 'framer', f(fr.trigger), f(ms(fr.duration)), f(ms(fr.delay)), f(fr.easing), f(locks.trigger), f(locks.duration), f(locks.delay), f(locks.easing)].join('\t')
  }
  const model = bridge.model
  const pick = bridge.pick
  if (model && pick) {
    const { file, line, col } = at
    const classes = String(pick.classes ?? '').split(/\s+/).filter(Boolean)
    const nameMatches = (declared, live) => declared === live || new RegExp(`(^|_)${declared}__?[A-Za-z0-9-]{4,}(_\\d+)?$`).test(live)
    const classMatches = (selector, list) => {
      const wanted = String(selector ?? '').match(/^\.([\w-]+)$/)?.[1]
      return Boolean(wanted) && list.some((c) => nameMatches(wanted, c))
    }
    const use = (model.uses ?? []).find((u) => {
      if (u.kind === 'tailwind') return u.file === file && u.line === line && u.col === col && Boolean(u.transition)
      if (u.kind === 'transition') return classMatches(u.selector, classes)
      return false
    })
    const timing = use ? (use.kind === 'tailwind' ? use.transition : use.timing) : null
    if (timing) {
      const easing = presetOfCss(timing.easing) ?? 'custom'
      return ['motion', 'css', f(String(Math.round(timing.duration ?? 0))), f(String(Math.round(timing.delay ?? 0))), f(easing), f(JSON.stringify(use))].join('\t')
    }
  }
  return 'motion\tnone'
}

function presetOfCss(easing) {
  const word = String(easing ?? '').trim().toLowerCase()
  if (word === 'linear') return 'linear'
  if (word === 'ease-in') return 'ease-in'
  if (word === 'ease-out') return 'ease-out'
  if (word === 'ease-in-out') return 'ease-in-out'
  const m = word.match(/^cubic-bezier\(([^)]*)\)$/)
  if (!m) return null
  const pts = m[1].split(',').map(Number)
  const same = (a) => a.length === pts.length && a.every((n, i) => Math.abs(n - pts[i]) < 0.0001)
  if (same([0.4, 0, 0.2, 1])) return 'standard'
  if (same([0.16, 1, 0.3, 1])) return 'expo-out'
  if (same([0.87, 0, 0.13, 1])) return 'expo-in-out'
  return null
}

function sendMotion() {
  say([motionRow()])
}

function sendClasses() {
  const view = bridge.classes
  if (!view || !bridge.source) return
  if (view.at !== sourceTextOf(bridge.source)) return
  const own = view.element ?? []
  const rows = []
  for (const info of own) {
    rows.push(['cls', f(info.name), f(info.home?.file ?? ''), f(String(info.elements ?? 0)), f(String(info.files ?? 0))].join('\t'))
  }
  const ownKeys = new Set(own.map((c) => c.key))
  const more = (view.inFile ?? []).filter((c) => !ownKeys.has(c.key)).length
  if (more > 0) rows.push(`clsmore\t${more}`)
  if (rows.length) say(rows)
}

function sourceTextOf(s) {
  return `${s.file}:${s.line}:${s.col}`
}

function pickRows(pick) {
  const tag = tagOf(pick)
  const label = labelOf(pick, tag)
  const source = pick.source ?? { file: '', line: 0, col: 0 }
  const srcText = sourceTextOf(source)
  const crumbs = crumbsOf(pick, label)
  const text = clean(pick.rendered ?? pick.text ?? '')
  const states = (pick.states ?? []).join(',')
  const shownClasses = String(pick.classes ?? '').split(/\s+/).filter((c) => c && !/^s-[A-Za-z0-9_-]{6,}$/.test(c)).join(' ')
  const sel = ['sel', f(tag), f(label), f(srcText), f(source.file), f(String(source.line)), f(String(source.col)), f(shownClasses), f(crumbs), f(text), pick.ownText ? '1' : '0', f(String(pick.rem ?? 16)), f(String(pick.viewport ?? 0)), f(String(pick.parentWidth ?? 0)), f(String(pick.instanceIndex ?? 0)), f(states)].join('\t')
  const rows = [sel]
  const styles = pick.styles ?? {}
  for (const key of DESIGN_KEYS) {
    if (!(key in styles)) continue
    if (HIDDEN_STYLE_KEYS.has(key)) {
      rows.push(`style\t${key}\t${f(styles[key])}`)
      continue
    }
    rows.push(`style\t${key}\t${f(normaliseStyle(key, styles[key]))}`)
  }
  for (const key of Object.keys(styles)) {
    if (DESIGN_KEYS.includes(key) || HIDDEN_STYLE_KEYS.has(key)) continue
    rows.push(`style\t${key}\t${f(normaliseStyle(key, styles[key]))}`)
  }
  for (const attr of pick.attributes ?? []) {
    if (!EDITABLE_ATTR.test(attr.name) || attr.name.startsWith('data-feega')) continue
    rows.push(`attr\t${f(attr.name)}\t${f(attr.value)}`)
  }
  rows.push(motionRow())
  return { rows, source, srcText, tag, label, crumbs, text, sourceObj: source }
}

function pickHead(slot, pick, info) {
  const rect = pick.rect ?? { x: 0, y: 0, width: 0, height: 0 }
  const c = pick.styles ?? {}
  const press = /^(A|BUTTON|INPUT)$/.test((info.tag || '').toUpperCase()) ? 1 : 0
  const title = info.tag === 'button' ? 'Button' : info.tag === 'a' ? 'Link' : info.label
  const fields = [slot, info.srcText, title, rect.x, rect.y, rect.width, rect.height, info.text, info.crumbs, c.padding ?? '', c['font-size'] ?? '', c['border-radius'] ?? '', press]
  return ['pick', ...fields].map((v) => clean(v)).join('\t')
}

function tellHost(info, slot) {
  const at = info.srcText
  send({ kind: 'selected', at })
  send({ kind: 'classes', at })
  send({ kind: 'read-motion', at })
  send({ kind: 'motion-scan' })
  bridge.wired = at
}

function adoptPick(pick, slot) {
  if (!pick?.source) return
  const source = pick.source
  const prev = bridge.source ? sourceTextOf(bridge.source) : ''
  const next = sourceTextOf(source)
  bridge.pick = pick
  bridge.slot = slot
  bridge.source = { file: source.file, line: source.line, col: source.col }
  bridge.instance = pick.instanceIndex ?? 0
  if (prev !== next) bridge.framer = null
  const info = pickRows(pick)
  say(info.rows)
  sayHead(pickHead(slot, pick, info))
  tellHost(info, slot)
  dispatchEvent(new CustomEvent('feega-picked', { detail: pick }))
}

function inspectSource(source, index) {
  const target = frames()[0]?.f
  if (!target && !frames().length) return
  const iframe = frames().find(({ f: f2 }) => slotOf(f2) === 0)?.f ?? frames()[0]?.f
  if (!iframe) return
  ask(iframe, { selector: selectorOf(source), index }).then((pick) => {
    if (pick) adoptPick(pick, slotOf(iframe))
  })
}

function refreshCurrent() {
  if (!bridge.source) return
  clearTimeout(bridge.refreshTimer)
  bridge.refreshTimer = setTimeout(() => {
    const iframe = frames().find(({ f }) => slotOf(f) === bridge.slot)?.f ?? frames()[0]?.f
    if (!iframe) return
    const src = sourceTextOf(bridge.source)
    ask(iframe, { selector: selectorOf(src), index: bridge.instance }).then((pick) => {
      if (pick) adoptPick(pick, slotOf(iframe))
    })
  }, REFRESH_DELAY_MS)
}

function onPointerDown(e) {
  bridge.down = { x: e.clientX, y: e.clientY }
}

function onPointerUp(e) {
  const down = bridge.down
  bridge.down = null
  if (!down) return
  if (Math.abs(e.clientX - down.x) > CLICK_SLOP_PX || Math.abs(e.clientY - down.y) > CLICK_SLOP_PX) return
  const hit = hitFrame(e.clientX, e.clientY)
  if (!hit) return
  bridge.lastClick = { iframe: hit.iframe, x: e.clientX, y: e.clientY }
  ask(hit.iframe, { x: hit.x, y: hit.y }).then((pick) => {
    if (pick) adoptPick(pick, hit.slot)
  })
}

window.addEventListener('pointerdown', onPointerDown, true)
window.addEventListener('pointerup', onPointerUp, true)

function handleMessage(event) {
  const data = event.data
  if (data?.type === PALETTE_RESULT) {
    bridge.palette = { document: data.document ?? [], tokens: data.tokens ?? [], fonts: data.fonts ?? [], missing: data.missing ?? [] }
    sendPalette()
    return
  }
  if (data?.type === INSPECT_RESULT) {
    const done = bridge.pending.get(data.id)
    if (done) {
      bridge.pending.delete(data.id)
      done(data.result ?? null)
    }
    return
  }
  if (data?.type === READY) {
    if (event.source) askPalette(event.source)
  }
}

window.addEventListener('message', handleMessage)

function notice(text) {
  say([`notice\t${f(text)}`])
}

function onEngine(message) {
  if (!message || typeof message !== 'object') return
  if (message.kind === 'app') {
    bridge.styling = clean(message.styling) || 'css'
    return
  }
  if (message.kind === 'edited') {
    if (message.ok === false) {
      notice(message.reason ?? message.note ?? 'The change was not written')
      return
    }
    notice('')
    if (bridge.source) {
      send({ kind: 'motion-scan' })
      send({ kind: 'read-motion', at: sourceTextOf(bridge.source) })
    }
    return
  }
  if (message.kind === 'preview' || message.kind === 'props-preview') {
    notice(message.reason ?? 'This change waits for approval')
    return
  }
  if (message.kind === 'classes') {
    bridge.classes = message.view ?? null
    sendClasses()
    return
  }
  if (message.kind === 'motion-props') {
    if (bridge.source && message.at === sourceTextOf(bridge.source)) {
      bridge.framer = message.framer ?? null
      sendMotion()
    }
    return
  }
  if (message.kind === 'motion') {
    bridge.model = message.model ?? null
    sendMotion()
    return
  }
}

window.addEventListener('feega-message', (e) => onEngine(e.detail))

let linkedBefore = false
addEventListener('feega-engine', () => {
  const linked = Boolean(globalThis.feegaEngine?.linked)
  if (linked && !linkedBefore) setTimeout(() => askCurrentPalette(), 120)
  linkedBefore = linked
})

function watchFrames() {
  for (const { f: iframe } of frames()) {
    if (iframe.dataset.insWatch) continue
    iframe.dataset.insWatch = '1'
    iframe.addEventListener('load', () => {
      setTimeout(() => askPalette(iframe), 120)
    })
  }
}

setInterval(() => {
  if (globalThis.feegaCalm?.moving()) return
  watchFrames()
}, 1000)
