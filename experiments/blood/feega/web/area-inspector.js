const INSPECT = 'feega:inspect'
const INSPECT_RESULT = 'feega:inspect:result'
const PALETTE = 'feega:palette'
const PALETTE_RESULT = 'feega:palette:result'
const READY = 'feega:source-map:ready'
const TEXT_EDIT = 'feega:text:edit'
const TEXT_DONE = 'feega:text:done'
const TEXT_CANCEL = 'feega:text:cancel'
const TEXT_END = 'feega:text:end'
const MOTION_READ = 'feega:motion:read'
const MOTION_STATE = 'feega:motion:state'
const MOTION_REPLAY = 'feega:motion:replay'
const MOTION_HOVER = 'feega:motion:hover'
const INSPECT_TIMEOUT_MS = 4000
const REFRESH_DELAY_MS = 450
const CLICK_SLOP_PX = 6
const DOUBLE_CLICK_MS = 360
const PAGE_SOURCE = '(page):0:0'
const HTML_SOURCE = '(html):0:0'
const WIDTH_SLOT = { 1440: 0, 390: 1, 768: 2, 1920: 3 }
const EDITABLE_ATTR = /^(data-[\w-]+|src|srcset|sizes|alt|title|aria-label|placeholder|poster|--[\w-]+)/
const COLOUR_KEYS = new Set(['color', 'background-color', 'border-top-color', 'outline-color', 'fill', 'stroke'])
const TEXT_TAGS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'a', 'button', 'label', 'li', 'strong', 'em', 'b', 'i', 'small', 'code', 'blockquote', 'figcaption', 'dt', 'dd', 'caption', 'legend', 'summary', 'cite', 'q'])
const HEAD_TAGS = new Set(['head', 'title', 'meta', 'link', 'script', 'style', 'base', 'noscript'])
const MEDIA_TAGS = new Set(['img', 'video', 'canvas', 'picture', 'iframe'])
const INPUT_TAGS = new Set(['input', 'textarea', 'select'])
const LAID_OUT = /^(inline-)?(flex|grid)$/
const MIXED = '__mixed'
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
const SOURCE_SELECT = '[data-feega-src'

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
  wiring: null,
  variants: null,
  motionState: null,
  animRequested: 0,
  state: 'default',
  selection: [],
  picks: new Map(),
  lastClick: null,
  nextId: 0,
  pending: new Map(),
  down: null,
  refreshTimer: 0,
  wired: '',
  pendingImage: null,
  editingText: false,
  wrapped: false
}

const clean = (v) => String(v ?? '').replace(/[\t\n\r]+/g, ' ').trim()
const f = (v) => { const s = clean(v); return s === '' ? '~' : s }
const say = (rows) => globalThis.feegaSay?.('inspector', rows.map((r) => (Array.isArray(r) ? r.join('\t') : String(r))))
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

function sourceTextOf(s) {
  return `${s.file}:${s.line}:${s.col}`
}

function parseAt(text) {
  const raw = String(text ?? '')
  const second = raw.lastIndexOf(':')
  const first = raw.lastIndexOf(':', second - 1)
  if (second < 0 || first < 0) return { file: raw, line: 1, col: 1 }
  return { file: raw.slice(0, first), line: Number(raw.slice(first + 1, second)) || 0, col: Number(raw.slice(second + 1)) || 0 }
}

function pickKey(pick) {
  return `${sourceTextOf(pick.source)}#${pick.instanceIndex ?? 0}`
}

function splitKey(key) {
  const at = String(key ?? '')
  const hash = at.lastIndexOf('#')
  const text = hash < 0 ? at : at.slice(0, hash)
  const instance = hash < 0 ? 0 : Number(at.slice(hash + 1)) || 0
  return { at: text, source: parseAt(text), instance }
}

function frameOfPick(pick) {
  if (!pick) return null
  const entry = frames().find(({ f: f2 }) => slotOf(f2) === bridge.slot)
  return entry?.f ?? frames()[0]?.f ?? null
}

function frameOfSlot(slot) {
  return frames().find(({ f: f2 }) => slotOf(f2) === slot)?.f ?? frames()[0]?.f ?? null
}

function frames() {
  return [...document.querySelectorAll('.page iframe')].filter((f2) => !f2.closest('.play-page')).map((f2) => ({ f: f2, w: f2.parentElement }))
}

function slotOf(iframe) {
  const width = iframe?.offsetWidth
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
    const width = iframe.offsetWidth || 1440
    const scale = r.width / width
    if (!scale) continue
    return { iframe, slot: slotOf(iframe), x: (x - r.left) / scale, y: (y - r.top) / scale }
  }
  return null
}

function ask(iframe, query) {
  const id = `panel-${++bridge.nextId}`
  return new Promise((resolve) => {
    const timer = setTimeout(() => { bridge.pending.delete(id); resolve(null) }, INSPECT_TIMEOUT_MS)
    bridge.pending.set(id, (pick) => { clearTimeout(timer); resolve(pick) })
    try { iframe?.contentWindow?.postMessage({ type: INSPECT, id, ...query }, '*') } catch { clearTimeout(timer); bridge.pending.delete(id); resolve(null) }
  })
}

function postFrame(iframe, message) {
  try { iframe?.contentWindow?.postMessage(message, '*') } catch {}
}

function askPalette(iframe) {
  try { iframe?.contentWindow?.postMessage({ type: PALETTE }, '*') } catch {}
}

function askCurrentPalette() {
  for (const { f: iframe } of frames()) askPalette(iframe)
}

function selectorOf(source) {
  const text = typeof source === 'string' ? source : sourceTextOf(source)
  if (text === PAGE_SOURCE) return 'body'
  if (text === HTML_SOURCE) return 'html'
  return `${SOURCE_SELECT}="${String(text).replace(/"/g, '\\"')}"]`
}

function tagOf(pick) {
  return String(pick?.html ?? '').match(/^<([a-zA-Z][\w-]*)/)?.[1]?.toLowerCase() ?? ''
}

function roleOf(pick, tag) {
  if (tag === 'html' || tag === 'body') return 'page'
  if (HEAD_TAGS.has(tag)) return 'head'
  if (tag === 'svg') return 'icon'
  if (MEDIA_TAGS.has(tag)) return 'media'
  if (INPUT_TAGS.has(tag)) return 'input'
  const display = pick?.styles?.display ?? ''
  if (LAID_OUT.test(display) && (pick?.elements ?? 0) > 0) return 'container'
  return pick?.ownText || pick?.inlineText || TEXT_TAGS.has(tag) ? 'text' : 'container'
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
  for (const missing of palette?.missing ?? []) rows.push(`palmiss\t${f(missing?.family)}`)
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
  sendAnimations()
}

function sendAnimations() {
  const at = bridge.source ? sourceTextOf(bridge.source) : ''
  const rows = ['animationsreset']
  for (const a of bridge.motionState?.animations ?? []) {
    if (a.source !== at) continue
    const iterations = a.iterations === 0 ? 'Infinite' : a.iterations === 1 ? 'Once' : `${a.iterations} times`
    rows.push(['anim', f(a.id), f(a.name), f(a.kind), f(`${Math.round(a.duration)} ms`), f(`${Math.round(a.delay)} ms`), f(a.easing), f(iterations)].join('\t'))
  }
  say(rows)
}

function declarationsOf(decls) {
  return Object.entries(decls ?? {}).map(([k, v]) => `${k}: ${v}`).join('; ')
}

function sendClasses() {
  const view = bridge.classes
  if (!view || !bridge.source) return
  if (view.at !== sourceTextOf(bridge.source)) return
  const own = view.element ?? []
  const rows = ['clsreset']
  for (let i = 0; i < own.length; i++) {
    const info = own[i]
    rows.push(['cls', f(info.name), f(info.home?.file ?? ''), f(String(info.elements ?? 0)), f(String(info.files ?? 0))].join('\t'))
    for (const rule of info.rules ?? []) {
      rows.push(['clsrule', i, f(rule.file), f(String(rule.line ?? 0)), f(rule.selector), f(rule.state ?? ''), f(rule.media ?? ''), f(declarationsOf(rule.declarations))].join('\t'))
    }
    for (const use of info.uses ?? []) {
      rows.push(['clsuse', i, f(use.file), f(String(use.line ?? 0)), f(String(use.col ?? 0)), use.dynamic ? '1' : '0'].join('\t'))
    }
  }
  const ownKeys = new Set(own.map((c) => c.key))
  const more = (view.inFile ?? []).filter((c) => !ownKeys.has(c.key)).length
  if (more > 0) rows.push(`clsmore\t${more}`)
  rows.push(`classdyn\t${view.dynamic ? '1' : '0'}`)
  say(rows)
}

function sendWiring() {
  if (!bridge.source) return
  const rows = ['wiringreset', 'wiring\t1']
  const w = bridge.wiring
  if (w) {
    if (w.link) {
      rows.push(['link', f(w.link.attr), w.link.editable ? '1' : '0', f(w.link.value ?? ''), w.link.newTab ? '1' : '0', w.link.tabEditable ? '1' : '0', f(w.link.reason ?? ''), f(w.link.at ? sourceTextOf(w.link.at) : '')].join('\t'))
    }
    for (const e of w.events ?? []) {
      rows.push(['event', f(e.attribute), f(e.event), f(e.handler ?? ''), f(e.at?.file ?? ''), f(String(e.at?.line ?? 0))].join('\t'))
    }
    for (const route of w.routes ?? []) rows.push(`route\t${f(route)}`)
    for (const offset of w.offsets ?? []) rows.push(`offset\t${f(offset)}`)
  }
  say(rows)
}

function sendVariants() {
  const rows = ['variantsreset']
  const v = bridge.variants
  if (v && bridge.pick && v.usage === sourceTextOf(bridge.pick.source)) {
    for (const axis of v.axes ?? []) {
      const current = axis.prop in (v.values ?? {}) ? v.values[axis.prop] : axis.default
      const lock = v.spread ? 'spread' : (v.dynamic ?? []).includes(axis.prop) ? 'dynamic' : ''
      rows.push(['variant', f(axis.prop), f((axis.options ?? []).join('|')), f(axis.default ?? ''), f(current ?? ''), f(lock)].join('\t'))
    }
  }
  say(rows)
}

function selectedPicks() {
  return bridge.selection.map((key) => bridge.picks.get(key)).filter(Boolean)
}

function sendSelectionRows() {
  const picks = selectedPicks()
  const rows = ['multireset']
  if (picks.length > 1) {
    rows.push(['multi', picks.length, bridge.selection.join('|')].join('\t'))
    for (const pick of picks) rows.push(`mname\t${f(labelOf(pick, tagOf(pick)))}`)
    for (const key of DESIGN_KEYS) {
      const values = picks.map((p) => normaliseStyle(key, p.styles?.[key] ?? ''))
      const same = values.every((v) => v === values[0])
      rows.push(`shared\t${key}\t${same ? (values[0] === '' ? '~' : values[0]) : MIXED}`)
    }
  }
  say(rows)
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
  const role = roleOf(pick, tag)
  const dynamic = bridge.classes?.view?.at === srcText && bridge.classes.view.dynamic ? '1' : '0'
  const sel = ['sel', f(tag), f(label), f(srcText), f(source.file), f(String(source.line)), f(String(source.col)), f(shownClasses), f(crumbs), f(text), pick.ownText ? '1' : '0', f(String(pick.rem ?? 16)), f(String(pick.viewport ?? 0)), f(String(pick.parentWidth ?? 0)), f(String(pick.instanceIndex ?? 0)), f(states), f(role), f(String(pick.elements ?? 0)), pick.inlineText ? '1' : '0', f(pick.component ? sourceTextOf(pick.component) : ''), f(String(pick.usage?.index ?? 0)), f(String(pick.usage?.count ?? 1)), f(pick.inner ?? ''), pick.page ? '1' : '0', dynamic].join('\t')
  const rows = [sel]
  const styles = pick.styles ?? {}
  for (const key of DESIGN_KEYS) {
    if (!(key in styles)) continue
    if (HIDDEN_STYLE_KEYS.has(key)) { rows.push(`style\t${key}\t${f(styles[key])}`); continue }
    rows.push(`style\t${key}\t${f(normaliseStyle(key, styles[key]))}`)
  }
  for (const key of Object.keys(styles)) {
    if (DESIGN_KEYS.includes(key) || HIDDEN_STYLE_KEYS.has(key)) continue
    rows.push(`style\t${key}\t${f(normaliseStyle(key, styles[key]))}`)
  }
  rows.push(`varcount\t${pick.variables?.length ?? 0}`)
  for (const variable of pick.variables ?? []) rows.push(['var', f(variable.name), f(variable.value)].join('\t'))
  for (const attr of pick.attributes ?? []) {
    const base = attr.name.replace(/-options$/, '')
    if (!EDITABLE_ATTR.test(base) || attr.name.startsWith('data-feega')) continue
    rows.push(['attr', f(attr.name), f(attr.value)].join('\t'))
  }
  for (const ancestor of pick.ancestors ?? []) {
    if (ancestor?.source) rows.push(['ancestor', f(ancestor.name ?? ''), f(sourceTextOf(ancestor.source))].join('\t'))
  }
  rows.push(['ancestor', f(label), f(srcText)].join('\t'))
  rows.push(motionRow())
  return { rows, source, srcText, tag, label, crumbs, text }
}

function pickHead(slot, pick, info) {
  const rect = pick.rect ?? { x: 0, y: 0, width: 0, height: 0 }
  const c = pick.styles ?? {}
  const press = /^(A|BUTTON|INPUT)$/.test((info.tag || '').toUpperCase()) ? 1 : 0
  const title = info.tag === 'button' ? 'Button' : info.tag === 'a' ? 'Link' : info.label
  const fields = [slot, info.srcText, title, rect.x, rect.y, rect.width, rect.height, info.text, info.crumbs, c.padding ?? '', c['font-size'] ?? '', c['border-radius'] ?? '', press]
  return ['pick', ...fields].map((v) => clean(v)).join('\t')
}

function selectedAt() {
  return bridge.source ? sourceTextOf(bridge.source) : ''
}

function askVariants() {
  const pick = bridge.pick
  if (!pick?.component) {
    bridge.variants = null
    say(['variantsreset'])
    return
  }
  send({ kind: 'read-variants', ask: { component: sourceTextOf(pick.component), usage: sourceTextOf(pick.source), which: pick.usage } })
}

function askProps() {
  const pick = bridge.pick
  if (!pick?.component) return
  send({ kind: 'read-props', ask: { component: sourceTextOf(pick.component), usage: sourceTextOf(pick.source), which: pick.usage } })
}

function tellHost(info) {
  const at = info.srcText
  send({ kind: 'selected', at })
  send({ kind: 'classes', at })
  send({ kind: 'read-motion', at })
  send({ kind: 'motion-scan' })
  send({ kind: 'wiring', at, instance: bridge.instance })
  askVariants()
  askProps()
  bridge.wired = at
  askCurrentPalette()
  const iframe = frameOfSlot(bridge.slot)
  if (iframe) {
    postFrame(iframe, { type: MOTION_READ, source: at })
    if (bridge.state !== 'default') postFrame(iframe, { type: 'feega:force', source: at, state: bridge.state })
  }
}

function adoptPick(pick, slot, options = {}) {
  if (!pick?.source) return
  const source = pick.source
  const key = pickKey(pick)
  const prev = bridge.source ? sourceTextOf(bridge.source) : ''
  const next = sourceTextOf(source)
  bridge.pick = pick
  bridge.slot = slot
  bridge.source = { file: source.file, line: source.line, col: source.col }
  bridge.instance = pick.instanceIndex ?? 0
  bridge.picks.set(key, pick)
  if (!options.keep) bridge.selection = [key]
  else if (!bridge.selection.includes(key)) bridge.selection.push(key)
  if (bridge.selection.length === 0) bridge.selection = [key]
  if (prev !== next) {
    bridge.framer = null
    bridge.wiring = null
    bridge.variants = null
    bridge.state = 'default'
  }
  if (!options.keep) return adoptSingle(pick, slot, key)
  return adoptSingle(pick, slot, key)
}

function adoptSingle(pick, slot, key) {
  const source = pick.source
  const info = pickRows(pick)
  say(info.rows)
  sayHead(pickHead(slot, pick, info))
  sendSelectionRows()
  tellHost(info)
  dispatchEvent(new CustomEvent('feega-picked', { detail: pick }))
}

function refreshCurrent() {
  if (!bridge.source) return
  clearTimeout(bridge.refreshTimer)
  bridge.refreshTimer = setTimeout(() => {
    const iframe = frameOfSlot(bridge.slot)
    if (!iframe) return
    const src = sourceTextOf(bridge.source)
    ask(iframe, { selector: selectorOf(src), index: bridge.instance }).then((pick) => {
      if (pick) adoptPick(pick, slotOf(iframe), { keep: true })
    })
  }, REFRESH_DELAY_MS)
}

function inspectSource(source, index = 0) {
  const iframe = frameOfSlot(bridge.slot)
  if (!iframe) return
  const text = typeof source === 'string' ? source : sourceTextOf(source)
  ask(iframe, { selector: selectorOf(text), index }).then((pick) => {
    if (!pick) return
    bridge.selection = [pickKey(pick)]
    adoptPick(pick, slotOf(iframe))
  })
}

function moveSelection(move) {
  if (!bridge.source) return
  const iframe = frameOfSlot(bridge.slot)
  if (!iframe) return
  ask(iframe, { from: sourceTextOf(bridge.source), move }).then((pick) => {
    if (!pick) return
    bridge.selection = [pickKey(pick)]
    adoptPick(pick, slotOf(iframe))
  })
}

function clearSelection() {
  if (!bridge.pick) return
  bridge.selection = [pickKey(bridge.pick)]
  sendSelectionRows()
}

function postTextEdit() {
  if (!bridge.source) return
  const iframe = frameOfSlot(bridge.slot)
  if (!iframe) return
  bridge.editingText = true
  postFrame(iframe, { type: 'feega:mode', mode: 'design' })
  postFrame(iframe, { type: TEXT_EDIT, selector: selectorOf(bridge.source), index: bridge.instance })
}

function localLink(edit) {
  return { kind: 'link', at: selectedAt(), edit, instance: bridge.instance }
}

function askAt(pick, base) {
  const ask = { ...base, at: sourceTextOf(pick.source), instance: pick.instanceIndex ?? 0, rem: pick.rem ?? 16, viewport: pick.viewport ?? 0 }
  if (ask.css && pick.styles) ask.undoCss = Object.fromEntries(Object.keys(ask.css).map((key) => [key, pick.styles[key] ?? '']))
  return ask
}

function pickImage(callback) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  input.style.display = 'none'
  input.addEventListener('change', () => {
    const file = input.files?.[0]
    input.remove()
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result ?? '')
      const comma = text.indexOf(',')
      callback(file.name, comma >= 0 ? text.slice(comma + 1) : text)
    }
    reader.readAsDataURL(file)
  })
  document.body.append(input)
  input.click()
}

function localOp(message) {
  const op = String(message.op ?? '')
  const arg = clean(message.arg ?? '')
  const value = clean(message.value ?? '')
  if (op === 'state') {
    bridge.state = value || 'default'
    const iframe = frameOfSlot(bridge.slot)
    if (iframe && bridge.source) postFrame(iframe, { type: 'feega:force', source: selectedAt(), state: bridge.state })
    return
  }
  if (op === 'select') {
    const split = splitKey(arg)
    inspectSource(split.at, split.instance)
    return
  }
  if (op === 'parent' || op === 'child' || op === 'next' || op === 'previous') {
    moveSelection(op)
    return
  }
  if (op === 'cycle') {
    moveSelection('parent')
    return
  }
  if (op === 'edit-text') {
    postTextEdit()
    return
  }
  if (op === 'select-clear') {
    clearSelection()
    return
  }
  if (op === 'open') {
    const at = parseAt(arg)
    send({ kind: 'open', at })
    return
  }
  if (op === 'replay') {
    const iframe = frameOfSlot(bridge.slot)
    if (!iframe) return
    if (bridge.framer?.trigger === 'hover' && bridge.source) postFrame(iframe, { type: MOTION_HOVER, source: selectedAt() })
    else postFrame(iframe, { type: MOTION_REPLAY })
    setTimeout(() => postFrame(iframe, { type: MOTION_READ, source: selectedAt() }), 250)
    return
  }
  if (op === 'add-animation') {
    send({ kind: 'motion-add', at: selectedAt() })
    setTimeout(() => {
      const iframe = frameOfSlot(bridge.slot)
      if (iframe) postFrame(iframe, { type: MOTION_READ, source: selectedAt() })
    }, 600)
    return
  }
  if (op === 'font-load') {
    if (arg) send({ kind: 'font-load', family: arg })
    return
  }
  if (op === 'copy') {
    const pick = bridge.pick
    if (!pick) return
    const text = `Feega selection\nsource: ${selectedAt()}\nselector: ${selectorOf(bridge.source)}\ntext: "${clean(pick.rendered ?? pick.text ?? '')}"`
    navigator.clipboard?.writeText(text).catch(() => {})
    send({ kind: 'copy', text })
    return
  }
  if (op === 'duplicate' || op === 'delete') {
    if (!bridge.source) return
    const pick = bridge.pick
    send({ kind: 'structure', op, at: selectedAt(), instance: bridge.instance, route: globalThis.feegaEngine?.route ?? '/', viewport: pick?.viewport ?? 0, selector: selectorOf(bridge.source) })
    return
  }
  if (op === 'image-replace') {
    pickImage((name, data) => send({ kind: 'image-replace', at: selectedAt(), name, data }))
    return
  }
  if (op === 'image-upload') {
    const at = arg.startsWith('fill:') ? Number(arg.slice(5)) || 0 : 0
    bridge.pendingImage = { kind: 'fill', index: at }
    pickImage((name, data) => send({ kind: 'image-upload', name, data }))
    return
  }
  if (op === 'variant') {
    const v = bridge.variants
    const pick = bridge.pick
    const axis = v?.axes?.find((a) => a.prop === arg)
    if (!v || !pick?.component || !axis) return
    const ask = { component: sourceTextOf(pick.component), usage: sourceTextOf(pick.source), which: pick.usage, ...(value === axis.default ? { set: {}, remove: [arg] } : { set: { [arg]: value }, remove: [] }) }
    send({ kind: 'apply-props', ask })
    return
  }
  if (op === 'force') {
    const iframe = frameOfSlot(bridge.slot)
    if (iframe && bridge.source) postFrame(iframe, { type: 'feega:force', source: selectedAt(), state: value })
  }
}

function wrapSend() {
  const orig = globalThis.feegaSend
  if (typeof orig !== 'function' || orig.__inspectorWrap || bridge.wrapped) return
  const wrapped = (json) => {
    let m
    try { m = JSON.parse(json) } catch { orig(json); return }
    if (m && typeof m === 'object' && m.kind === '__inspector') {
      localOp(m)
      return
    }
    if (m && typeof m === 'object' && m.ask && typeof (m.ask.multi ?? m.multi) === 'string') {
      const keys = String(m.ask.multi ?? m.multi).split('|').filter(Boolean)
      const base = { ...m.ask }
      delete base.multi
      const asks = keys.map((key) => {
        const split = splitKey(key)
        const pick = bridge.picks.get(key)
        const ask = { ...base, at: split.at, instance: split.instance }
        if (pick) {
          ask.rem = pick.rem ?? 16
          ask.viewport = pick.viewport ?? 0
          if (ask.css) ask.undoCss = Object.fromEntries(Object.keys(ask.css).map((k) => [k, pick.styles?.[k] ?? '']))
        }
        return ask
      })
      orig(JSON.stringify({ kind: 'edit-many', asks, google: false }))
      return
    }
    orig(json)
    if (m?.kind === 'apply-props') {
      orig(JSON.stringify({ kind: 'usage', event: 'focus_props_changed', dims: propDims(m.ask) }))
    }
  }
  wrapped.__inspectorWrap = true
  globalThis.feegaSend = wrapped
  bridge.wrapped = true
}

function propDims(ask) {
  const set = Object.values(ask?.set ?? {})
  const toggle = set.length > 0 && set.every((value) => String(value) === 'true' || String(value) === 'false')
  return { control: toggle ? 'toggle' : 'select', prop_count: set.length + (ask?.remove?.length ?? 0) }
}

function choosePick(pick, hit, mods) {
  if (!pick) return
  const key = pickKey(pick)
  const toggle = mods.shiftKey || mods.metaKey || mods.ctrlKey
  if (toggle) {
    if (bridge.selection.includes(key)) {
      bridge.selection = bridge.selection.filter((k) => k !== key)
      if (bridge.selection.length === 0) clearSelection()
      else {
        const lastKey = bridge.selection[bridge.selection.length - 1]
        const last = bridge.picks.get(lastKey)
        if (last) adoptPick(last, slotOf(hit.iframe), { keep: true })
        sendSelectionRows()
      }
      return
    }
    bridge.selection = [...bridge.selection, key]
    adoptPick(pick, slotOf(hit.iframe), { keep: true })
    return
  }
  bridge.selection = [key]
  adoptPick(pick, slotOf(hit.iframe))
}

function onPointerDown(e) {
  bridge.down = { x: e.clientX, y: e.clientY, shiftKey: e.shiftKey, metaKey: e.metaKey, ctrlKey: e.ctrlKey, altKey: e.altKey }
}

function onPointerUp(e) {
  const down = bridge.down
  bridge.down = null
  if (!down) return
  if (Math.abs(e.clientX - down.x) > CLICK_SLOP_PX || Math.abs(e.clientY - down.y) > CLICK_SLOP_PX) return
  const hit = hitFrame(e.clientX, e.clientY)
  if (!hit) return
  bridge.lastClick = { iframe: hit.iframe, x: e.clientX, y: e.clientY }
  const now = Date.now()
  const fast = bridge.lastTap && now - bridge.lastTap.t < DOUBLE_CLICK_MS && Math.abs(e.clientX - bridge.lastTap.x) <= CLICK_SLOP_PX && Math.abs(e.clientY - bridge.lastTap.y) <= CLICK_SLOP_PX
  bridge.lastTap = { t: now, x: e.clientX, y: e.clientY }
  ask(hit.iframe, { x: hit.x, y: hit.y }).then((pick) => {
    if (!pick) return
    if (fast && !down.shiftKey && !down.metaKey && !down.ctrlKey) {
      bridge.selection = [pickKey(pick)]
      adoptPick(pick, hit.slot)
      postTextEdit()
      return
    }
    if (down.altKey && bridge.source && pickKey(pick) === pickKey(bridge.pick ?? pick)) {
      moveSelection('parent')
      return
    }
    choosePick(pick, hit, down)
  })
}

function editableTarget(target) {
  return Boolean(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable === true))
}

function onKey(e) {
  if (editableTarget(e.target)) return
  if (!bridge.source) return
  const mod = e.metaKey || e.ctrlKey
  const key = String(e.key || '')
  if (mod && !e.altKey) {
    const lower = key.toLowerCase()
    if (lower === 'd') { e.preventDefault(); localOp({ op: 'duplicate' }); return }
    if (lower === 'c' && !window.getSelection()?.toString()) { e.preventDefault(); localOp({ op: 'copy' }); return }
    return
  }
  if (e.altKey && key === 'Enter') { e.preventDefault(); moveSelection('parent'); return }
  if (key === 'Escape') return
  if (key === 'Delete' || key === 'Backspace') { e.preventDefault(); localOp({ op: 'delete' }); return }
  if (key === 'Enter') { e.preventDefault(); moveSelection(e.shiftKey ? 'parent' : 'child'); return }
  if (key === 'Tab') { e.preventDefault(); moveSelection(e.shiftKey ? 'previous' : 'next'); return }
  if (key === 'ArrowUp') { e.preventDefault(); moveSelection('parent'); return }
  if (key === 'ArrowDown') { e.preventDefault(); moveSelection('child'); return }
  if (key === 'ArrowLeft') { e.preventDefault(); moveSelection('previous'); return }
  if (key === 'ArrowRight') { e.preventDefault(); moveSelection('next'); return }
}

window.addEventListener('pointerdown', onPointerDown, true)
window.addEventListener('pointerup', onPointerUp, true)
window.addEventListener('keydown', onKey, true)
window.addEventListener('feega-native-pick', ({ detail }) => adoptPick(detail.pick, detail.slot))

function handleMessage(event) {
  const data = event.data
  if (!data || typeof data !== 'object') return
  if (data.type === PALETTE_RESULT) {
    bridge.palette = { document: data.document ?? [], tokens: data.tokens ?? [], fonts: data.fonts ?? [], missing: data.missing ?? [] }
    sendPalette()
    return
  }
  if (data.type === INSPECT_RESULT) {
    const done = bridge.pending.get(data.id)
    if (done) {
      bridge.pending.delete(data.id)
      done(data.result ?? null)
    }
    return
  }
  if (data.type === READY) {
    if (event.source) {
      try { event.source.postMessage({ type: 'feega:mode', mode: 'design' }, '*') } catch {}
      askPalette(event.source)
      setTimeout(() => askPalette(event.source), 300)
    }
    return
  }
  if (data.type === TEXT_DONE) {
    bridge.editingText = false
    const source = String(data.source ?? '')
    const pick = bridge.pick
    if (source && data.text !== data.was) {
      const ask = { at: source, prop: 'text', value: String(data.text ?? ''), was: String(data.was ?? ''), instance: pick?.instanceIndex ?? 0, rem: pick?.rem ?? 16, viewport: pick?.viewport ?? 0 }
      send({ kind: 'edit', ask })
      say([['notice', f('Saved text')].join('\t')])
    }
    return
  }
  if (data.type === TEXT_CANCEL || data.type === TEXT_END) {
    bridge.editingText = false
    return
  }
  if (data.type === MOTION_STATE) {
    bridge.motionState = { animations: data.animations ?? [], time: data.time ?? 0, playing: Boolean(data.playing) }
    sendAnimations()
    return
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
    say([`styling\t${f(bridge.styling)}`])
    return
  }
  if (message.kind === 'edited') {
    if (message.ok === false) {
      notice(message.reason ?? message.note ?? 'The change was not written')
      return
    }
    notice('')
    if (message.select) {
      inspectSource(sourceTextOf(message.select), message.selectInstance ?? 0)
      return
    }
    if (bridge.source) {
      send({ kind: 'motion-scan' })
      send({ kind: 'read-motion', at: selectedAt() })
      send({ kind: 'wiring', at: selectedAt(), instance: bridge.instance })
      send({ kind: 'classes', at: selectedAt() })
      askVariants()
      refreshCurrent()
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
    if (!message.at || message.at === selectedAt()) {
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
  if (message.kind === 'wiring') {
    if (message.at && message.at !== selectedAt()) return
    if (message.instance !== undefined && message.instance !== bridge.instance) return
    bridge.wiring = message.wiring ?? null
    sendWiring()
    return
  }
  if (message.kind === 'variants') {
    if (message.usage && message.usage !== selectedAt()) return
    bridge.variants = message
    sendVariants()
    return
  }
  if (message.kind === 'image-saved') {
    const pending = bridge.pendingImage
    bridge.pendingImage = null
    if (pending?.kind === 'fill' && bridge.pick && message.url) {
      const current = String(bridge.pick.styles?.['background-image'] ?? 'none')
      const parts = current.trim() === 'none' || current.trim() === '' ? [] : current.split(/,(?![^(]*\))/).map((p) => p.trim())
      while (parts.length <= pending.index) parts.push('')
      parts[pending.index] = `url("${message.url}")`
      const value = parts.filter(Boolean).join(', ') || 'none'
      const ask = askAt(bridge.pick, { prop: 'class', family: 'arbitrary:background-image', value: `[background-image:${value.replace(/\s+/g, '_')}]`, css: { 'background-image': value }, scope: 'element' })
      send({ kind: 'edit', ask })
    }
    return
  }
  if (message.kind === 'agent-point' || message.kind === 'show' || message.kind === 'located') {
    const at = message.source ?? message.at ?? null
    if (at && typeof at === 'object' && at.file) inspectSource(sourceTextOf(at), 0)
    return
  }
}

window.addEventListener('feega-message', (e) => onEngine(e.detail))

let linkedBefore = false
addEventListener('feega-engine', () => {
  wrapSend()
  const linked = Boolean(globalThis.feegaEngine?.linked)
  if (linked && !linkedBefore) {
    setTimeout(() => askCurrentPalette(), 120)
    setTimeout(() => askCurrentPalette(), 700)
  }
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
