export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').replace(/[\u001e\u001f]/g, ' ').trim()
const count = (s) => {
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0
}
const num = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0)

const CARD_W = 425
const CROP_H = 266
const HEAD_H = 36
const TOP = 130
const LEFT = 40
const COLUMN_GAP = 260
const ROW_GAP = 64
const FOLDER_GAP = 36
const MAX_COLUMN_H = 3400
const ENTRY_W = 240
const ENTRY_H = 64
const ENTRY_GAP = 24
const LANE_MARGIN = 24
const SPREAD_SLOTS = 9
const SPREAD = 7
const SCENE_W = 596
const OPEN_MARGIN = 60
const OPEN_DROP = 30
const HEADING_PAD = 16
const HEADING_TOP = 28

const REASONS = {
  'server-only': 'server only',
  'own-flag': 'own flag',
  'own-check': 'own check',
  'not-followed': 'code not followed',
  'handled-elsewhere': 'handled somewhere else',
  'may-wait': 'may not wait',
  'sign-in': 'needs a sign in',
  example: 'needs an example',
  capture: 'did not show'
}

const store = {
  flows: [],
  results: {},
  map: null,
  cache: [],
  mapHeights: {},
  mapSent: false,
  replaying: null
}

const say = (rows) => {
  globalThis.feegaSay?.('flows', rows)
}

let rawSend = null
const command = (msg) => {
  if (!msg || typeof msg !== 'object') return false
  if (msg.kind === 'flows-open') {
    sendEngine({ kind: 'flows-show' })
    sendEngine({ kind: 'flow-map-show' })
    sendEngine({ kind: 'flows-cache-show' })
    return true
  }
  if (msg.kind === 'flows-map') {
    sendEngine({ kind: 'flow-map-show' })
    return true
  }
  if (msg.kind === 'flows-replay') {
    void replayFlow(clean(msg.slug))
    return true
  }
  if (msg.kind === 'flows-map-opened') {
    sendEngine({ kind: 'flow-map-opened', route: clean(msg.route) })
    return true
  }
  return false
}

const sendEngine = (value) => {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  rawSend?.(text)
}

const dispatchSend = (json) => {
  let parsed = null
  try {
    parsed = typeof json === 'string' ? JSON.parse(json) : json
  } catch {
    parsed = null
  }
  if (!command(parsed)) {
    if (typeof json === 'string') rawSend?.(json)
  }
}

try {
  let outerSend = null
  Object.defineProperty(globalThis, 'feegaSend', {
    configurable: true,
    get() {
      return outerSend ?? dispatchSend
    },
    set(fn) {
      if (typeof fn !== 'function') return
      if (rawSend) outerSend = fn
      else rawSend = fn
    }
  })
} catch {}

function pathOf(url) {
  try {
    return new URL(String(url), 'http://flow.local').pathname
  } catch {
    return String(url ?? '')
  }
}

function isLoginPath(path) {
  return /^\/(login|signin|sign-in|auth|account\/login)/.test(String(path ?? ''))
}

const quotedName = (step) => step?.name ?? /'(.+)'/.exec(step?.label ?? '')?.[1]?.replace(/\u2026$/, '')

function stepResult(slug, index) {
  return store.results[`${slug}#${index}`] ?? null
}

function stepStatus(slug, index) {
  const result = stepResult(slug, index)
  if (!result) return 0
  if (result.status === 'passed') return 1
  if (result.status === 'broken') return 2
  return 0
}

function flowMark(flow) {
  const results = flow.steps.map((_, i) => stepResult(flow.slug, i))
  if (results.some((r) => r?.status === 'broken')) return 2
  if (results.some((r) => r?.status === 'passed')) return 1
  return 0
}

function flowRows(flows, reset) {
  const rows = [`flows-begin\t${reset ? 1 : 0}`]
  const counters = { human: 0, agent: 0 }
  flows.forEach((entry, fi) => {
    const flow = entry?.flow ?? {}
    const audience = flow.audience === 'agent' ? 1 : 0
    const slug = clean(flow.slug)
    const name = clean(flow.name)
    const id = `${audience === 1 ? 'A' : 'F'}${(counters[audience === 1 ? 'agent' : 'human'] += 1)}`
    const findings = Array.isArray(flow.findings) ? flow.findings.length : 0
    const finalMark = store.flowMarks?.[slug] ?? flowMark(flow)
    rows.push(['flow', fi, id, slug, name, audience, num(flow.viewport?.w), num(flow.viewport?.h), findings, finalMark].join('\t'))
    const steps = Array.isArray(flow.steps) ? flow.steps : []
    steps.forEach((step, si) => {
      const kind = clean(step?.kind)
      const headless = kind === 'tool' || kind === 'api' ? 1 : 0
      const hasImage = Boolean(entry?.images?.[step?.image])
      const result = stepResult(slug, si)
      rows.push([
        'step', fi, si, kind, clean(step?.label), clean(step?.url), hasImage ? 1 : 0, headless, stepStatus(slug, si), clean(result?.reason ?? '')
      ].join('\t'))
    })
  })
  rows.push('flows-end')
  return rows
}

function receiveFlows(message) {
  const flows = Array.isArray(message.flows) ? message.flows : []
  store.flows = flows
  say(flowRows(flows, true))
  if (store.map) sendMap()
}

function pictureHeights(entries) {
  const heights = {}
  for (const entry of entries) {
    const key = String(entry?.key ?? '')
    if (!key.startsWith('map::')) continue
    const route = key.slice(5)
    const snap = entry?.snap ?? {}
    const width = num(snap?.geometry?.width) || 1440
    const height = num(snap?.height)
    if (height > 0 && width > 0) heights[route] = Math.round((height * CARD_W) / width)
  }
  return heights
}

function depthKey(screen) {
  return screen.depth < 0 ? Number.MAX_SAFE_INTEGER : num(screen.depth)
}

function columnsOf(screens) {
  const depths = [...new Set(screens.map(depthKey))].sort((a, b) => a - b)
  return depths.map((depth) => ({
    depth,
    screens: screens.filter((s) => depthKey(s) === depth).sort((a, b) => String(a.folder ?? '').localeCompare(String(b.folder ?? '')) || String(a.route ?? '').localeCompare(String(b.route ?? '')))
  }))
}

function placeScreens(screens, firstCol, pictures) {
  const slots = []
  const titles = new Map()
  let col = firstCol
  for (const group of columnsOf(screens)) {
    titles.set(col, group.depth === Number.MAX_SAFE_INTEGER ? 'no way in found' : `step ${group.depth}`)
    let y = TOP
    let folder = ''
    for (const screen of group.screens) {
      if (folder !== '' && folder !== screen.folder) y += FOLDER_GAP
      const pic = pictures[screen.route] ?? CROP_H
      const height = HEAD_H + pic
      if (y > TOP && y + height - TOP > MAX_COLUMN_H) {
        col++
        y = TOP
      }
      slots.push({ id: screen.route, col, box: { x: 0, y, w: CARD_W, h: height }, pic })
      y += height + ROW_GAP
      folder = String(screen.folder ?? '')
    }
    col++
  }
  return { slots, titles }
}

function placeEntries(entries, edges, at) {
  const wanted = entries.map((entry) => {
    const target = edges.find((edge) => edge.from === entry.id)
    const slot = target ? at.get(target.to) : undefined
    return { entry, y: slot ? slot.box.y + CROP_H / 2 - ENTRY_H / 2 : TOP }
  })
  wanted.sort((a, b) => a.y - b.y)
  let floor = TOP
  return wanted.map(({ entry, y }) => {
    const top = Math.max(y, floor)
    floor = top + ENTRY_H + ENTRY_GAP
    return { id: entry.id, col: 0, box: { x: 0, y: top, w: ENTRY_W, h: ENTRY_H }, pic: ENTRY_H }
  })
}

function clearY(blocks, wanted) {
  const taken = (y) => blocks.some((block) => y > block.y - LANE_MARGIN && y < block.y + block.h + LANE_MARGIN)
  if (!taken(wanted)) return wanted
  const options = blocks.flatMap((block) => [block.y - LANE_MARGIN, block.y + block.h + LANE_MARGIN]).filter((y) => !taken(y))
  return options.reduce((best, y) => (Math.abs(y - wanted) < Math.abs(best - wanted) ? y : best), options[0] ?? wanted)
}

function layoutMap(entries, screens, edges, pictures) {
  const entryCols = entries.length > 0 ? 1 : 0
  const { slots: screenSlots, titles } = placeScreens(screens, entryCols, pictures)
  const byId = new Map(screenSlots.map((slot) => [slot.id, slot]))
  const entrySlots = placeEntries(entries, edges, byId)
  const slots = [...entrySlots, ...screenSlots]
  const lastCol = Math.max(0, ...slots.map((slot) => slot.col))
  const widthOf = (col) => (col === 0 && entryCols === 1 ? ENTRY_W : CARD_W)
  const xs = []
  let x = LEFT
  for (let col = 0; col <= lastCol; col++) {
    xs.push(x)
    x += widthOf(col) + COLUMN_GAP
  }
  slots.forEach((slot) => {
    slot.box.x = xs[slot.col]
  })
  const placements = slots.map((slot) => ({ id: slot.id, box: slot.box, picture: { x: slot.box.x, y: slot.box.y, w: slot.box.w, h: slot.pic } }))
  const slotOf = new Map(slots.map((slot) => [slot.id, slot]))
  const spread = new Map()
  const middleOf = (slot, entry) => slot.box.y + (entry ? ENTRY_H : CROP_H) / 2
  const arrows = []
  for (const edge of edges) {
    const from = slotOf.get(edge.from)
    const to = slotOf.get(edge.to)
    if (!from || !to || to.col < from.col) continue
    if (to.col === from.col) {
      const slot = (spread.get(-from.col - 1) ?? 0) + 1
      spread.set(-from.col - 1, slot)
      const gx = xs[from.col] - COLUMN_GAP / 2 + ((slot % SPREAD_SLOTS) - SPREAD_SLOTS / 2) * SPREAD
      const sy = middleOf(from, false)
      const ey = middleOf(to, false)
      arrows.push({ id: edge.id, from: edge.from, to: edge.to, points: [{ x: from.box.x, y: sy }, { x: gx, y: sy }, { x: gx, y: ey }, { x: to.box.x, y: ey }] })
      continue
    }
    const start = { x: from.box.x + widthOf(from.col), y: middleOf(from, from.col === 0 && entryCols === 1) }
    const end = { x: to.box.x, y: middleOf(to, false) }
    const slot = (spread.get(from.col) ?? 0) + 1
    spread.set(from.col, slot)
    const out = xs[from.col] + widthOf(from.col) + COLUMN_GAP / 2 + ((slot % SPREAD_SLOTS) - SPREAD_SLOTS / 2) * SPREAD
    const into = xs[to.col] - COLUMN_GAP / 2 + ((slot % SPREAD_SLOTS) - SPREAD_SLOTS / 2) * SPREAD
    const between = slots.filter((one) => one.col > from.col && one.col < to.col).map((one) => one.box)
    const lane = between.length === 0 ? null : clearY(between, end.y)
    const points = lane === null
      ? [start, { x: out, y: start.y }, { x: out, y: end.y }, end]
      : [start, { x: out, y: start.y }, { x: out, y: lane }, { x: into, y: lane }, { x: into, y: end.y }, end]
    arrows.push({ id: edge.id, from: edge.from, to: edge.to, points })
  }
  const columns = [
    ...(entryCols === 1 ? [{ x: xs[0], w: ENTRY_W, title: 'ways in' }] : []),
    ...[...titles].map(([col, title]) => ({ x: xs[col], w: CARD_W, title }))
  ]
  const bottom = Math.max(TOP, ...slots.map((slot) => slot.box.y + slot.box.h))
  return { placements, arrows, columns, width: x - COLUMN_GAP + LEFT, height: bottom + 160 }
}

function targetOf(screen, map) {
  if (!screen.dynamic) return screen.route
  const edge = (map.edges ?? []).find((e) => e.to === screen.route && e.path)
  return edge ? String(edge.path).split(/[?#]/)[0] : null
}

function cellsOf(screen, map) {
  const target = targetOf(screen, map)
  const out = []
  if (target === null) out.push({ col: 'normal', kind: 'cannot', why: 'needs an example', file: screen.file, line: 0 })
  else if (screen.gated) out.push({ col: 'normal', kind: 'cannot', why: 'needs a sign in', file: screen.file, line: 0 })
  else out.push({ col: 'normal', kind: 'picture', why: '', file: screen.file, line: 0 })
  for (const col of ['loading', 'empty', 'error', 'signed-out']) {
    const check = screen.checks?.[col] ?? null
    const file = check?.file ?? screen.file
    const line = count(check?.line)
    if (check && check.verdict !== 'present') {
      const kind = check.verdict === 'missing' ? 'missing' : check.verdict === 'not-needed' ? 'not-needed' : 'unknown'
      const why = check.why ? (REASONS[check.why] ?? check.why) : ''
      out.push({ col, kind, why: clean(why), file, line })
      continue
    }
    if (check && check.way === null) {
      const why = REASONS[check.why ?? 'own-flag'] ?? String(check.why ?? 'own flag')
      out.push({ col, kind: 'cannot', why: clean(why), file, line })
      continue
    }
    if (target === null) {
      out.push({ col, kind: 'cannot', why: 'needs an example', file, line })
      continue
    }
    if (screen.gated && check?.way !== 'signed-out') {
      out.push({ col, kind: 'cannot', why: 'needs a sign in', file, line })
      continue
    }
    out.push({ col, kind: 'picture', why: '', file, line })
  }
  return out
}

function chipOf(screen) {
  const states = Array.isArray(screen.states) ? screen.states : []
  const cards = Array.isArray(screen.cards) ? screen.cards : []
  const named = states.slice(0, 4).map((state) => ({
    text: clean(state?.text ?? ''),
    hot: state?.kind === 'error' || state?.kind === 'not-found' || state?.kind === 'limit'
  }))
  const rest = states.length - named.length + count(screen.moreStates)
  const chips = rest > 0 ? [...named, { text: `${rest} more ${rest === 1 ? 'state' : 'states'}`, hot: false }] : named
  if (chips.length > 0) return { chip: chips[0].text, hot: chips[0].hot, more: states.length > 1 ? `+${states.length - 1}` : '' }
  if (states.length === 0 && cards.length > 0) return { chip: `${cards.length} ${cards.length === 1 ? 'state' : 'states'}`, hot: false, more: '' }
  return { chip: '', hot: false, more: '' }
}

function openingView(placements) {
  const first = placements.filter((one) => !String(one.id).startsWith('in:')).sort((a, b) => a.box.x - b.box.x || a.box.y - b.box.y)[0]
  if (!first) return { scale: 1, x: 0, y: 0 }
  const left = Math.min(...placements.map((one) => one.box.x))
  const span = first.box.x + first.box.w - left + 2 * OPEN_MARGIN
  const wide = Math.min(1, SCENE_W / Math.max(span, 1))
  const withMenu = wide >= 0.7
  const scale = withMenu ? wide : 1
  const y = OPEN_MARGIN - first.box.y * scale + OPEN_DROP
  return { scale, x: OPEN_MARGIN - (withMenu ? left : first.box.x) * scale, y: Math.max(y, HEADING_PAD - HEADING_TOP * scale) }
}

function mapRows(resetView) {
  const map = store.map
  if (!map) return []
  const entries = Array.isArray(map.entries) ? map.entries : []
  const screensRaw = Array.isArray(map.screens) ? map.screens : []
  const edges = Array.isArray(map.edges) ? map.edges : []
  const screens = screensRaw.map((screen) => ({ ...screen, gated: Boolean(screen.gated) }))
  const pictures = { ...pictureHeights(store.cache), ...store.mapHeights }
  const layout = map.layout && Object.keys(map.layout).length > 0 && Object.keys(pictures).length === 0
    ? map.layout
    : layoutMap(entries, screens, edges, pictures)
  const placements = new Map((layout.placements ?? []).map((one) => [one.id, one]))
  const screenCells = new Map(screens.map((screen) => [screen.route, cellsOf(screen, map)]))
  const allCells = [...screenCells.values()].flat()
  const ways = entries.length
  const states = screens.reduce((sum, s) => sum + (Array.isArray(s.states) ? s.states.length : 0) + count(s.moreStates), 0)
  const unseen = screens.filter((s) => Array.isArray(s.marks) && s.marks.includes('unseen')).length
  const changed = screens.filter((s) => Array.isArray(s.marks) && s.marks.includes('changed')).length
  const noError = screens.filter((s) => screenCells.get(s.route)?.find((c) => c.col === 'error')?.kind === 'missing').length
  const missing = allCells.filter((c) => c.kind === 'missing').length
  const cannot = allCells.filter((c) => c.kind === 'cannot').length
  const rows = [`map-begin\t${resetView ? 1 : 0}`]
  rows.push(['map-meta', clean(map.project), clean(map.framework), clean(map.note ?? ''), clean(map.notFound ?? ''), ways, screens.length, states, unseen, changed, noError, missing, cannot].join('\t'))
  if (resetView) {
    const open = openingView(layout.placements ?? [])
    rows.push(['map-view', open.scale, open.x, open.y].join('\t'))
  }
  for (const entry of entries) {
    const spot = placements.get(entry.id)
    if (!spot) continue
    rows.push(['map-entry', clean(entry.id), spot.box.x, spot.box.y, spot.box.w, spot.box.h, clean(entry.title), clean(entry.note)].join('\t'))
  }
  for (const column of layout.columns ?? []) {
    rows.push(['map-column', column.x, column.w, clean(column.title)].join('\t'))
  }
  for (const screen of screens) {
    const spot = placements.get(screen.route)
    if (!spot) continue
    const chip = chipOf(screen)
    const marks = Array.isArray(screen.marks) ? screen.marks.join(',') : ''
    rows.push(['map-screen', clean(screen.route), spot.box.x, spot.box.y, spot.box.w, spot.box.h, clean(screen.title), clean(screen.file), screen.dynamic ? 1 : 0, screen.gated ? 1 : 0, clean(marks), clean(chip.chip), chip.hot ? 1 : 0, clean(chip.more), num(screen.depth)].join('\t'))
  }
  for (const screen of screens) {
    for (const cell of screenCells.get(screen.route) ?? []) {
      rows.push(['cell', clean(screen.route), clean(cell.col), clean(cell.kind), clean(cell.why), clean(cell.file), cell.line].join('\t'))
    }
  }
  for (const arrow of layout.arrows ?? []) {
    const points = Array.isArray(arrow.points) ? arrow.points : []
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i]
      const b = points[i + 1]
      if (!a || !b) continue
      if (a.x === b.x && a.y === b.y) continue
      rows.push(['seg', a.x, a.y, b.x, b.y].join('\t'))
    }
  }
  rows.push('map-end')
  return { rows }
}

function sendMap() {
  const reset = !store.mapSent
  const out = mapRows(reset)
  if (!out || !out.rows) return
  store.mapSent = true
  say(out.rows)
}

function receiveMap(message) {
  store.map = message.map ?? null
  if (!store.map) return
  sendMap()
}

function receiveCache(message) {
  store.cache = Array.isArray(message.entries) ? message.entries : []
  if (store.map) sendMap()
}

let requestId = 0

function waitFrame(frame, url, base) {
  return new Promise((resolve) => {
    let landed = null
    const heard = (event) => {
      if (event.source !== frame.contentWindow) return
      const data = event.data
      if (!data || data.focus) return
      if (data.type === 'feega:source-map:ready' || data.type === 'feega:location') {
        landed = pathOf(data.path ?? '/')
      }
    }
    addEventListener('message', heard)
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      removeEventListener('message', heard)
      setTimeout(() => resolve(landed), 600)
    }
    const timer = setTimeout(finish, 20000)
    frame.addEventListener('load', () => {
      clearTimeout(timer)
      setTimeout(finish, 600)
    }, { once: true })
    try {
      frame.src = new URL(url, base).href
    } catch {
      finish()
    }
  })
}

function askStep(frame, step) {
  const win = frame.contentWindow
  if (!win) return Promise.resolve({ ok: false, error: 'the frame has no window' })
  const id = ++requestId
  let origin = '*'
  try {
    origin = new URL(frame.src).origin
  } catch {}
  return new Promise((resolve) => {
    const heard = (event) => {
      if (event.source !== win) return
      if (event.data?.type !== 'feega:replayed' || event.data.id !== id) return
      done({ ...event.data })
    }
    const timer = setTimeout(() => done({ ok: false, error: 'the page did not answer' }), 8000)
    const done = (answer) => {
      clearTimeout(timer)
      removeEventListener('message', heard)
      resolve(answer)
    }
    addEventListener('message', heard)
    try {
      win.postMessage({ type: 'feega:replay', id, step }, origin)
    } catch (error) {
      done({ ok: false, error: String(error?.message ?? error) })
    }
  })
}

function setResult(slug, index, status, reason) {
  store.results[`${slug}#${index}`] = { status, reason: clean(reason ?? '') }
}

function replayPatch(rows) {
  say(rows)
}

async function replayFlow(slug) {
  if (store.replaying !== null) return
  const found = store.flows.find((entry) => clean(entry?.flow?.slug) === slug)
  if (!found) {
    say([`replay-end\t${clean(slug)}\t2\tNo flow ${clean(slug)} on the Flows map.`])
    return
  }
  const flow = found.flow
  const steps = Array.isArray(flow.steps) ? flow.steps : []
  const base = String(globalThis.feegaEngine?.url ?? '')
  if (!globalThis.feegaEngine?.linked || base === '') {
    say([`replay-end\t${clean(slug)}\t2\tengine not connected`])
    return
  }
  store.replaying = slug
  for (let i = 0; i < steps.length; i++) {
    delete store.results[`${slug}#${i}`]
  }
  say([`replay-start\t${slug}`, `replay-reset\t${slug}`])
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  const viewport = flow.viewport ?? { w: 1440, h: 900 }
  frame.style.cssText = `position:fixed;left:0;top:0;width:${num(viewport.w)}px;height:${num(viewport.h)}px;border:0;opacity:0;pointer-events:none;z-index:-1`
  document.body.appendChild(frame)
  let failed = null
  try {
    let current = flow.start ?? '/'
    const landed = await waitFrame(frame, current, base)
    if (landed && isLoginPath(landed) && !isLoginPath(pathOf(current))) {
      failed = { index: 0, reason: `Reached ${pathOf(landed)} instead of ${pathOf(current)}` }
    }
    for (let i = 0; i < steps.length && !failed; i++) {
      const step = steps[i] ?? {}
      const own = String(step.url ?? '')
      if (/^https?:\/\//.test(own)) {
        failed = { index: i, reason: `${own} is on another site and cannot be pictured. No browser found.` }
        break
      }
      if (i > 0 && pathOf(own) !== pathOf(current)) {
        const next = await waitFrame(frame, own, base)
        current = next || own
      }
      current = own
      const arrives = step.kind === 'navigate' || (step.kind === 'open' && !step.name)
      if (arrives) {
        setResult(slug, i, 'passed', '')
        replayPatch([`replay-step\t${slug}\t${i}\t1\t`])
        continue
      }
      const next = steps[i + 1]?.url
      const reply = await askStep(frame, {
        kind: step.kind,
        src: step.src ?? null,
        value: step.value,
        nth: step.nth,
        name: quotedName(step),
        scroll: step.scroll
      })
      if (reply.ok === false) {
        failed = { index: i, reason: reply.error ? 'The page did not answer' : 'Element not found' }
        break
      }
      setResult(slug, i, 'passed', '')
      replayPatch([`replay-step\t${slug}\t${i}\t1\t`])
      if (reply.url) current = pathOf(reply.url)
      else if (next) current = next
      const reachable = steps.slice(i + 1).map((one) => pathOf(one?.url ?? ''))
      if (reply.url && next && !reachable.includes(pathOf(reply.url))) {
        failed = { index: i, reason: `Reached ${pathOf(reply.url)} instead of ${pathOf(next)}` }
      }
    }
  } catch (error) {
    failed = failed ?? { index: 0, reason: String(error?.message ?? error) }
  } finally {
    frame.remove()
  }
  if (failed) {
    setResult(slug, failed.index, 'broken', failed.reason)
    store.flowMarks = { ...(store.flowMarks ?? {}), [slug]: 2 }
    say([
      `replay-step\t${slug}\t${failed.index}\t2\t${clean(failed.reason)}`,
      `replay-end\t${slug}\t2\t`
    ])
  } else {
    store.flowMarks = { ...(store.flowMarks ?? {}), [slug]: 1 }
    say([`replay-end\t${slug}\t1\t`])
  }
  store.replaying = null
}

addEventListener('feega-message', (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  if (message.kind === 'flows') receiveFlows(message)
  else if (message.kind === 'flow-map') receiveMap(message)
  else if (message.kind === 'flows-cache') receiveCache(message)
})
