export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const v = (s) => { const t = clean(s); return t === '' ? '~' : t }
const plain = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ')
const raw = (s) => { const t = String(s ?? '').replace(/[\t\r\n]+/g, ' '); return t === '' ? '~' : t }
const bit = (b) => (b ? '1' : '0')
const num = (n) => (Number.isFinite(Number(n)) ? String(Number(n)) : '0')
const SAY = (rows) => { globalThis.feegaSay?.('motion', rows) }
const un = (s) => (s === '~' ? '' : String(s ?? ''))

const UseKind = { Animation: 'animation', Transition: 'transition', Tailwind: 'tailwind' }
const PRESETS = [
  { id: 'linear', label: 'Linear', css: 'linear', framer: '"linear"', bezier: null },
  { id: 'ease-in', label: 'Ease in', css: 'ease-in', framer: '"easeIn"', bezier: null },
  { id: 'ease-out', label: 'Ease out', css: 'ease-out', framer: '"easeOut"', bezier: null },
  { id: 'ease-in-out', label: 'Ease in out', css: 'ease-in-out', framer: '"easeInOut"', bezier: null },
  { id: 'standard', label: 'Standard', css: 'cubic-bezier(0.4, 0, 0.2, 1)', framer: '[0.4, 0, 0.2, 1]', bezier: [0.4, 0, 0.2, 1] },
  { id: 'expo-out', label: 'Expo out', css: 'cubic-bezier(0.16, 1, 0.3, 1)', framer: '[0.16, 1, 0.3, 1]', bezier: [0.16, 1, 0.3, 1] },
  { id: 'expo-in-out', label: 'Expo in out', css: 'cubic-bezier(0.87, 0, 0.13, 1)', framer: '[0.87, 0, 0.13, 1]', bezier: [0.87, 0, 0.13, 1] }
]
const clamp01 = (x) => Math.min(1, Math.max(0, x))
const round3 = (x) => Math.round(x * 1000) / 1000
const clampNum = (x) => String(Math.round(x * 1000) / 1000)
function springEasing() {
  const points = Array.from({ length: 25 }, (_, i) => {
    const t = i / 24
    return { value: i === 24 ? 1 : 1 - Math.exp(-7 * t) * Math.cos(9 * t) }
  }).map((p) => ({ value: round3(p.value) }))
  return { kind: 'linear', points }
}
const EASING_PRESETS = [
  { id: 'linear', label: 'Linear', easing: { kind: 'keyword', name: 'linear' } },
  { id: 'ease', label: 'Ease', easing: { kind: 'keyword', name: 'ease' } },
  { id: 'ease-in', label: 'Ease in', easing: { kind: 'keyword', name: 'ease-in' } },
  { id: 'ease-out', label: 'Ease out', easing: { kind: 'keyword', name: 'ease-out' } },
  { id: 'ease-in-out', label: 'Ease in out', easing: { kind: 'keyword', name: 'ease-in-out' } },
  { id: 'expo-in-out', label: 'Expo in out', easing: { kind: 'bezier', x1: 0.87, y1: 0, x2: 0.13, y2: 1 } },
  { id: 'back', label: 'Back', easing: { kind: 'bezier', x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 } },
  { id: 'steps', label: 'Steps', easing: { kind: 'steps', count: 4, jump: 'jump-end' } },
  { id: 'spring', label: 'Spring', easing: springEasing() }
]
const KEYWORDS = {
  linear: null,
  ease: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 },
  'ease-in': { x1: 0.42, y1: 0, x2: 1, y2: 1 },
  'ease-out': { x1: 0, y1: 0, x2: 0.58, y2: 1 },
  'ease-in-out': { x1: 0.42, y1: 0, x2: 0.58, y2: 1 }
}
const JUMPS = new Set(['jump-start', 'jump-end', 'jump-none', 'jump-both'])

function parseEasing(text) {
  const value = String(text ?? '').trim()
  if (value in KEYWORDS) {
    return { kind: 'keyword', name: value }
  }
  const bezier = /^cubic-bezier\(([^)]*)\)$/.exec(value)
  if (bezier) {
    const parts = bezier[1].split(',').map((p) => Number(p.trim()))
    return parts.length === 4 && parts.every(Number.isFinite) ? { kind: 'bezier', x1: parts[0], y1: parts[1], x2: parts[2], y2: parts[3] } : null
  }
  const steps = /^steps\(([^)]*)\)$/.exec(value)
  if (steps) {
    const [count, jump = 'jump-end'] = steps[1].split(',').map((p) => p.trim())
    return Number.isInteger(Number(count)) && Number(count) > 0 && JUMPS.has(jump) ? { kind: 'steps', count: Number(count), jump } : null
  }
  const linear = /^linear\(([^)]*)\)$/.exec(value)
  if (linear) {
    const parsed = linear[1].split(',').map((p) => p.trim().split(/\s+/)).map(([val, at]) => ({ value: Number(val), at: at === undefined ? undefined : parseFloat(at) / 100 }))
    return parsed.length >= 2 && parsed.every((p) => Number.isFinite(p.value) && (p.at === undefined || Number.isFinite(p.at))) ? { kind: 'linear', points: parsed } : null
  }
  return null
}

function serializeEasing(easing) {
  if (easing.kind === 'keyword') {
    return easing.name
  }
  if (easing.kind === 'bezier') {
    return `cubic-bezier(${[easing.x1, easing.y1, easing.x2, easing.y2].map(clampNum).join(', ')})`
  }
  if (easing.kind === 'steps') {
    return easing.jump === 'jump-end' ? `steps(${easing.count})` : `steps(${easing.count}, ${easing.jump})`
  }
  return `linear(${easing.points.map((p) => (p.at === undefined ? clampNum(p.value) : `${clampNum(p.value)} ${clampNum(p.at * 100)}%`)).join(', ')})`
}

function bezierOf(easing) {
  if (easing.kind === 'bezier') {
    return easing
  }
  return easing.kind === 'keyword' ? KEYWORDS[easing.name] : null
}

function sampleBezier(b, x) {
  const at = (t, a, c) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * c + t * t * t
  let low = 0
  let high = 1
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2
    if (at(mid, b.x1, b.x2) < x) {
      low = mid
    } else {
      high = mid
    }
  }
  return at((low + high) / 2, b.y1, b.y2)
}

function sampleSteps(easing, x) {
  const { count, jump } = easing
  if (jump === 'jump-start') {
    return Math.min(1, Math.ceil(x * count) / count)
  }
  if (jump === 'jump-none') {
    return Math.min(1, Math.floor(x * count) / Math.max(1, count - 1))
  }
  if (jump === 'jump-both') {
    return Math.min(1, (Math.floor(x * count) + 1) / (count + 1))
  }
  return Math.min(1, Math.floor(x * count) / count)
}

function sampleLinear(points, x) {
  const at = points.map((p, i) => p.at ?? (i === 0 ? 0 : i === points.length - 1 ? 1 : undefined))
  const filled = at.map((value, i) => {
    if (value !== undefined) {
      return value
    }
    let before = 0
    for (let j = i; j >= 0; j--) {
      if (at[j] !== undefined) {
        before = j
        break
      }
    }
    let after = points.length - 1
    for (let j = i + 1; j < at.length; j++) {
      if (at[j] !== undefined) {
        after = j
        break
      }
    }
    return at[before] + ((at[after] - at[before]) * (i - before)) / (after - before)
  })
  let next = filled.findIndex((p) => p >= x)
  if (next <= 0) {
    next = Math.max(0, next)
    return points[next].value
  }
  const span = filled[next] - filled[next - 1]
  return span === 0 ? points[next].value : points[next - 1].value + ((points[next].value - points[next - 1].value) * (x - filled[next - 1])) / span
}

function sampleEasing(easing, x) {
  if (easing.kind === 'steps') {
    return sampleSteps(easing, x)
  }
  if (easing.kind === 'linear') {
    return sampleLinear(easing.points, x)
  }
  const b = bezierOf(easing)
  return b ? sampleBezier(b, x) : x
}

function easingLabel(text) {
  const parsed = parseEasing(text)
  if (!parsed) {
    return String(text ?? '')
  }
  const serialized = serializeEasing(parsed)
  const preset = EASING_PRESETS.find((p) => serializeEasing(p.easing) === serialized)
  if (preset) {
    return preset.label
  }
  if (parsed.kind === 'steps') {
    return parsed.count === 4 ? 'Steps' : `Steps ${parsed.count}`
  }
  return 'Custom'
}

function curveSamples(easing, samples) {
  const parsed = parseEasing(easing)
  return Array.from({ length: samples + 1 }, (_, i) => {
    const x = i / samples
    return Math.round((parsed ? sampleEasing(parsed, x) : x) * 1000) / 1000
  }).join(',')
}

function presetOfCss(easing) {
  const word = String(easing ?? '').trim().toLowerCase()
  const match = /^cubic-bezier\(([^)]*)\)$/.exec(word)
  const pts = match ? match[1].split(',').map(Number) : null
  const same = (a) => pts && a && a.length === pts.length && a.every((n, i) => Math.abs(n - pts[i]) < 0.0001)
  const found = PRESETS.find((p) => p.css === word || (pts && p.bezier && same(p.bezier)))
  return found ? found.id : null
}

function presetRow(id) {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0]
}

const state = {
  linked: false,
  motionOn: false,
  lang: '',
  route: '',
  pick: null,
  model: { keyframes: [], uses: [] },
  heardMotion: null,
  framer: null,
  live: { animations: [], time: 0, playing: false },
  open: false,
  selected: null,
  stop: null,
  focus: null,
  drag: null,
  preview: null,
  motionTimer: 0,
  wiring: { at: '', instance: undefined, wiring: null },
  tx: { open: false, table: null, prefs: null, query: '', filter: 'all', closed: [], menu: false, bumps: {}, lastWrite: null, selected: null },
  flows: { phase: 'idle', rec: null, loaded: [], stored: [], captureId: 0, results: {}, marks: {}, replaying: null, account: false },
  ui: { barOpen: '', keyframesOpen: false, moreOpen: false, adding: { prop: '', value: '' }, easingOpen: '' },
  baseSend: null,
  wrapped: false,
  lastAt: '',
  lastRoute: '/'
}

const pickSource = () => state.pick?.source ?? { file: '', line: 0, col: 0 }
const sourceText = (s) => `${s?.file ?? ''}:${s?.line ?? 0}:${s?.col ?? 0}`
const currentAt = () => (state.pick ? sourceText(pickSource()) : '')
const currentInstance = () => state.pick?.instanceIndex

function engine(message) {
  if (typeof state.baseSend === 'function') {
    state.baseSend(JSON.stringify(message))
  }
}

function pageFrames() {
  return [...document.querySelectorAll('.page iframe')].filter((f) => f.getAttribute('src'))
}

function liveFrames() {
  return pageFrames().filter((f) => !f.closest('.play-page') && f.parentElement?.style.visibility !== 'hidden')
}

function activeFrame() {
  const visible = liveFrames().find((f) => {
    const r = f.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  })
  return visible ?? liveFrames()[0] ?? pageFrames()[0] ?? null
}

function originOf(frame) {
  try {
    return new URL(frame.src).origin
  } catch {
    return '*'
  }
}

function postFrame(frame, message) {
  try {
    if (frame?.contentWindow) {
      frame.contentWindow.postMessage(message, originOf(frame))
    }
  } catch {}
}

function postPage(message) {
  const frame = activeFrame()
  if (frame) {
    postFrame(frame, message)
  }
}

const targetPage = () => activeFrame()

function motionTracksBase() {
  return tracksOf(state.live.animations, state.model)
}

function nameMatches(declared, live) {
  return declared === live || new RegExp(`(^|_)${declared}__?[A-Za-z0-9-]{4,}(_\\d+)?$`).test(live)
}

function classMatches(selector, classes) {
  const wanted = String(selector ?? '').match(/^\.([\w-]+)$/)?.[1]
  const given = String(classes ?? '').split(/\s+/).filter(Boolean)
  return Boolean(wanted) && given.some((c) => nameMatches(wanted, c))
}

function baseName(file) {
  return String(file ?? '').slice(String(file ?? '').lastIndexOf('/') + 1)
}

function useOfAnimation(a, model) {
  const found = (model.uses ?? []).find((u) => {
    if (u.kind === UseKind.Tailwind) {
      return a.source !== null && `${u.file}:${u.line}:${u.col}` === a.source && Boolean(a.kind === 'animation' ? u.animation : u.transition)
    }
    if (u.kind === UseKind.Animation) {
      return a.kind === 'animation' && nameMatches(u.name, a.name) && classMatches(u.selector, a.classes)
    }
    return a.kind === 'transition' && u.property === a.name && classMatches(u.selector, a.classes)
  })
  return found ?? null
}

function ruleOf(a, use, model) {
  const name = use?.kind === UseKind.Animation ? use.name : use?.kind === UseKind.Tailwind ? (use.animation?.name ?? a.name) : a.name
  const declared = (model.keyframes ?? []).filter((k) => nameMatches(k.name, name))
  return declared.find((k) => !k.builtin) ?? declared[0] ?? null
}

function labelOfTrack(a, use) {
  if (use?.kind === UseKind.Tailwind) {
    return `${baseName(use.file)}:${use.line} ${use.animation?.name ?? 'transition'}`
  }
  return use ? `${use.selector} ${a.kind === 'animation' ? use.name : a.name}` : `${a.source ?? 'element'} ${a.name}`
}

function tracksOf(animations, model) {
  return (animations ?? []).map((a) => {
    const use = useOfAnimation(a, model)
    const rule = a.kind === 'animation' ? ruleOf(a, use, model) : null
    return { id: a.id, label: labelOfTrack(a, use), source: a.source, kind: a.kind, name: a.name, duration: a.duration, delay: a.delay, easing: a.easing, iterations: a.iterations, stops: a.stops ?? [], use, rule, editable: use !== null, end: a.delay + a.duration * Math.max(1, a.iterations) }
  })
}

function allTracks() {
  return tracksOf(state.live.animations, state.model)
}

function focusTracks(tracks, focus) {
  return focus === null ? tracks : tracks.filter((t) => t.source === focus)
}

function motionTracks() {
  return focusTracks(allTracks(), state.focus)
}

function totalOf(tracks) {
  return Math.max(1000, ...tracks.map((t) => t.end))
}

function motionTotal() {
  return totalOf(motionTracks())
}

function selectedTrack() {
  return allTracks().find((t) => t.id === state.selected) ?? null
}

const TICK_STEPS = [100, 250, 500, 1000, 2000, 5000, 10000]

function rulerTicks(total) {
  const step = TICK_STEPS.find((s) => total / s <= 6) ?? TICK_STEPS[TICK_STEPS.length - 1]
  const count = Math.floor(total / step)
  return Array.from({ length: count + 1 }, (_, i) => i * step)
}

function stopTimes(track) {
  return (track.stops ?? []).map((s) => ({ offset: s.offset, time: Math.round(track.delay + s.offset * track.duration), props: s.props }))
}

const SEGMENT_PROP = 'animation-timing-function'

function segmentsOf(track) {
  const offsets = [...new Set([0, ...(track.stops ?? []).map((s) => s.offset), 1])].sort((a, b) => a - b)
  const declared = (offset) => track.rule?.stops?.find((s) => s.offset === offset)?.decls?.[SEGMENT_PROP]
  return offsets.slice(0, -1).map((from, i) => {
    const own = declared(from)
    return { from, to: offsets[i + 1], easing: own ?? track.easing, own: own !== undefined }
  })
}

function timeText(ms) {
  return `${ms} ms`
}

function iterationsText(count) {
  return count === 0 ? 'Infinite' : count === 1 ? 'Once' : `${count} times`
}

function rowsOf(tracks, source) {
  return tracks.filter((t) => t.source === source).map((t) => ({ id: t.id, name: t.name, kind: t.kind, duration: timeText(t.duration), delay: timeText(t.delay), easing: t.easing, iterations: iterationsText(t.iterations), editable: t.editable }))
}

function sectionView({ enabled, timelineOpen, rows }) {
  if (!enabled) {
    return 'off'
  }
  if (!rows.length) {
    return 'empty'
  }
  return timelineOpen ? 'editor' : 'list'
}

function classMatchesAt(selector, classes) {
  return classMatches(selector, classes)
}

function useOfTiming(uses, at, classes) {
  return (
    (uses ?? []).find((use) => {
      if (use.kind === UseKind.Tailwind) {
        return use.file === at.file && use.line === at.line && use.col === at.col
      }
      if (use.kind === UseKind.Transition) {
        return classMatches(use.selector, classes)
      }
      return false
    }) ?? null
  )
}

function timingOf(use) {
  if (!use) {
    return null
  }
  if (use.kind === UseKind.Tailwind) {
    return use.transition ?? null
  }
  if (use.kind === UseKind.Transition) {
    return use.timing ?? null
  }
  return null
}

const LOCK_HINT = {
  dynamic: 'Set by an expression: change it in code',
  spring: 'A spring has no fixed duration: change it in code',
  triggers: 'Several triggers are set: change them in code',
  'no-target': 'No animation target to move'
}

function cellOf(value, lock) {
  return { value: value === undefined ? null : value, lock: lock ?? null }
}

function framerView(f) {
  return {
    trigger: cellOf(f.trigger, f.locks?.trigger),
    duration: cellOf(f.duration === null || f.duration === undefined ? null : Math.round(f.duration * 1000), f.locks?.duration),
    delay: cellOf(f.delay === null || f.delay === undefined ? null : Math.round(f.delay * 1000), f.locks?.delay),
    easing: cellOf(f.easing, f.locks?.easing)
  }
}

function cssView(timing) {
  return {
    trigger: null,
    duration: cellOf(Math.round(timing.duration ?? 0), null),
    delay: cellOf(Math.round(timing.delay ?? 0), null),
    easing: cellOf(presetOfCss(timing.easing) ?? 'custom', null)
  }
}

function motionSectionInfo() {
  const at = sourceText(pickSource())
  const pick = state.pick
  if (!pick) {
    return { at, view: null, framer: null, use: null, scanned: false }
  }
  const framer = state.heardMotion && state.heardMotion.at === at ? state.heardMotion.framer : null
  const use = framer ? null : useOfTiming(state.model?.uses, pickSource(), pick.classes)
  const timing = use ? timingOf(use) : null
  const view = framer ? framerView(framer) : timing ? cssView(timing) : null
  const scanned = /transition|duration-|ease-|delay-/.test(String(pick.classes ?? ''))
  return { at, view, framer, use, timing, scanned }
}

function replayOf(framer, trigger) {
  if (!framer) {
    return 'force'
  }
  return trigger === 'hover' ? 'hover' : 'reload'
}

function framerWrite(field, raw) {
  if (field === 'duration' || field === 'delay') {
    return { field, value: String(Number(raw) / 1000) }
  }
  return { field, value: raw }
}

function cssWrite(field, raw) {
  if (field === 'duration' || field === 'delay') {
    return { field, value: `${raw}ms` }
  }
  return { field, value: presetRow(raw).css }
}

const MOTION_SETTLE_MS = 700
const MOTION_READ_GAP_MS = 120
const POLL_MS = 100

function motionAfterWrite() {
  const at = state.live.time
  setTimeout(() => {
    postPage({ type: 'feega:motion:read' })
    setTimeout(() => postPage({ type: 'feega:motion:seek', time: at }), MOTION_READ_GAP_MS)
  }, MOTION_SETTLE_MS)
}

function motionAfterAdd() {
  setTimeout(() => {
    postPage({ type: 'feega:motion:read', source: state.focus })
    setTimeout(() => postPage({ type: 'feega:motion:replay' }), MOTION_READ_GAP_MS)
  }, MOTION_SETTLE_MS)
}

function ensureMotionPoll() {
  if (state.live.playing) {
    if (!state.motionTimer) {
      state.motionTimer = setInterval(() => postPage({ type: 'feega:motion:read' }), POLL_MS)
    }
  } else if (state.motionTimer) {
    clearInterval(state.motionTimer)
    state.motionTimer = 0
  }
}

function openMotion(open, focus = null) {
  state.open = open
  state.focus = open ? focus : null
  if (open) {
    engine({ kind: 'motion-scan' })
    motionRead(focus)
  }
  emitMotion()
}

function motionRead(source) {
  const message = { type: 'feega:motion:read' }
  if (source !== undefined) {
    message.source = source
  }
  postPage(message)
}

const driver = {
  read: (source) => motionRead(source),
  seek: (time) => postPage({ type: 'feega:motion:seek', time }),
  play: (playing) => postPage({ type: 'feega:motion:play', playing }),
  replay: () => postPage({ type: 'feega:motion:replay' }),
  hover: (source) => postPage({ type: 'feega:motion:hover', source }),
  ease: (id, offset, easing) => postPage({ type: 'feega:motion:ease', id, offset, easing }),
  scan: () => engine({ kind: 'motion-scan' }),
  trigger: () => {
    if (!state.pick) {
      return
    }
    const at = currentAt()
    postPage({ type: 'feega:motion:catch', source: at })
    postPage({ type: 'feega:force', source: at, state: 'hover' })
  },
  edit: (edit) => {
    engine({ kind: 'motion-edit', edit })
    motionAfterWrite()
  },
  add: (at) => {
    if (!state.motionOn) {
      engine({ kind: 'setting', key: 'feegaInspect.motion', value: true })
      state.motionOn = true
    }
    engine({ kind: 'motion-add', at })
    motionAfterAdd()
  }
}

function motionLiveHeard(live) {
  state.live = { animations: live.animations ?? [], time: live.time ?? 0, playing: Boolean(live.playing) }
  const stillThere = state.live.animations.some((a) => a.id === state.selected)
  if (!stillThere) {
    state.selected = null
    state.stop = null
  }
  ensureMotionPoll()
  emitMotion()
}

function addMotion(at) {
  driver.add(at)
  openMotion(true, at)
}

function motionOpenMotion(open, focus = null) {
  openMotion(open, focus)
}

function emitMotion() {
  const rows = ['mreset']
  const tracks = motionTracks()
  const total = totalOf(tracks)
  const selectedTrackNow = selectedTrack()
  const bar = selectedTrackNow
  rows.push(['motion-main', bit(state.motionOn), bit(state.open), num(state.live.time), bit(state.live.playing), v(state.selected ?? ''), state.stop === null ? '' : num(state.stop), v(state.focus ?? ''), num(total), num(tracks.length), bit(Boolean(bar)), num(state.stop === null ? -1 : state.stop)].join('\t'))
  for (const tick of rulerTicks(total)) {
    rows.push(['mtick', num(tick), `${(tick / 1000).toFixed(2)}s`].join('\t'))
  }
  for (const track of tracks) {
    const kindLabel = track.use?.kind === UseKind.Tailwind ? 'tw' : track.kind === 'animation' ? 'anim' : 'trans'
    const labelTitle = track.use ? track.label : `${track.label}: not found in source`
    const pv = state.preview && state.preview.id === track.id ? state.preview : null
    const shownDelay = pv && pv.delay !== undefined ? pv.delay : track.delay
    const shownDuration = pv && pv.duration !== undefined ? pv.duration : track.duration
    rows.push(['mtrack', v(track.id), v(track.label), v(labelTitle), v(kindLabel), bit(track.editable), v(track.kind), v(track.name), num(shownDelay), num(shownDuration), v(track.easing), num(track.iterations), bit(track.use !== null), bit(track.rule !== null), bit(Boolean(track.rule?.builtin)), v(track.rule?.name ?? ''), v(track.rule?.file ?? ''), v(track.source ?? ''), num(track.duration), num(track.delay)].join('\t'))
    const stops = stopTimes(track)
    for (const stop of stops) {
      const movable = track.editable && track.rule && !track.rule.builtin
      const on = state.selected === track.id && state.stop === stop.offset
      const offset = pv && pv.stop === stop.offset && pv.offset !== undefined ? pv.offset : stop.offset
      rows.push(['mstop', num(shownDelay), num(shownDuration), num(offset), bit(movable), bit(on), num(Math.round(offset * 100))].join('\t'))
    }
    for (const seg of segmentsOf(track)) {
      rows.push(['mseg', num(seg.from), num(seg.to), bit(seg.own), curveSamples(seg.easing, 24), v(seg.easing)].join('\t'))
    }
  }
  const info = motionSectionInfo()
  if (info.view) {
    const vw = info.view
    rows.push([
      'msection', v(info.at), v(info.framer ? 'framer' : 'css'), bit(Boolean(vw.trigger)),
      v(vw.trigger?.value ?? ''), v(vw.trigger?.lock ? LOCK_HINT[vw.trigger.lock] : ''), bit(vw.trigger?.lock !== null && vw.trigger?.lock !== undefined),
      v(vw.duration.value === null ? '' : String(vw.duration.value)), v(vw.duration.lock ? LOCK_HINT[vw.duration.lock] : ''), bit(vw.duration.lock !== null),
      v(vw.delay.value === null ? '' : String(vw.delay.value)), v(vw.delay.lock ? LOCK_HINT[vw.delay.lock] : ''), bit(vw.delay.lock !== null),
      v(vw.easing.value ?? ''), v(vw.easing.lock ? LOCK_HINT[vw.easing.lock] : ''), bit(vw.easing.lock !== null),
      v(replayOf(Boolean(info.framer), info.framer?.trigger ?? null)), bit(info.scanned)
    ].join('\t'))
  } else {
    rows.push('msection\tnone')
  }
  const at = sourceText(pickSource())
  const animRows = rowsOf(allTracks(), at)
  const here = state.focus === at
  const mine = animRows.some((r) => r.id === state.selected)
  const view = sectionView({ enabled: state.motionOn, timelineOpen: state.open, rows: animRows })
  rows.push(['anim-main', v(at), v(view), bit(here), bit(mine), bit(animRows.length > 0)].join('\t'))
  for (const row of animRows) {
    rows.push(['anim-row', v(row.id), v(row.name), v(row.kind), v(row.duration), v(row.delay), v(row.iterations), v(row.easing), curveSamples(row.easing, 16), bit(state.selected === row.id && view === 'editor')].join('\t'))
  }
  emitBarRows(rows, selectedTrackNow)
  SAY(rows)
}

function emitBarRows(rows, track) {
  if (!track) {
    rows.push('mbar\tnone')
    return
  }
  const stops = track.rule?.stops ?? []
  const segments = segmentsOf(track)
  const writable = Boolean(track.use) && !track.rule?.builtin
  const segment = track.kind === 'animation' && state.stop !== null ? (segments.find((s) => s.from === state.stop) ?? null) : null
  rows.push([
    'mbar', v(track.id), v(track.label), bit(track.use !== null), num(track.duration), num(track.delay), v(track.easing), v(easingLabel(track.easing)), curveSamples(track.easing, 14),
    v(track.kind), v(track.name), num(track.iterations), v(iterationsText(track.iterations)), v(track.source ?? ''), bit(track.rule !== null), bit(Boolean(track.rule?.builtin)),
    v(track.rule?.name ?? ''), v(track.rule?.file ?? ''), num(stops.length), bit(writable),
    bit(segment !== null), segment ? num(segment.from) : '', segment ? num(segment.to) : '', segment ? v(segment.easing) : '', segment ? v(easingLabel(segment.easing)) : '', segment ? bit(segment.own) : '0',
    v(offsetHead(state.stop ?? 0)), v(track.use?.kind === UseKind.Tailwind && Boolean(track.use.animation) ? '1' : '0'),
    num(TICK_STEPS.length), v(state.ui.barOpen), v(state.ui.keyframesOpen ? 'keyframes' : state.ui.moreOpen ? 'more' : '')
  ].join('\t'))
  for (let index = 0; index < stops.length; index++) {
    const stop = stops[index]
    const seg = segments.find((s) => s.from === stop.offset) ?? null
    const chip = writable && index < stops.length - 1 && seg ? seg : null
    rows.push([
      'mbstop', num(index), num(stop.offset), v(offsetHead(stop.offset)), bit(state.stop === stop.offset), bit(Boolean(chip)),
      chip ? num(chip.from) : '', chip ? num(chip.to) : '', chip ? v(chip.easing) : '', chip ? v(easingLabel(chip.easing)) : ''
    ].join('\t'))
    for (const [prop, value] of Object.entries(stop.decls ?? {})) {
      if (prop === SEGMENT_PROP) {
        continue
      }
      rows.push(['mbdecl', num(index), v(prop), v(value)].join('\t'))
    }
  }
  for (let index = 0; index < EASING_PRESETS.length; index++) {
    const preset = EASING_PRESETS[index]
    rows.push(['mbpreset', num(index), v(preset.id), v(preset.label), v(serializeEasing(preset.easing))].join('\t'))
  }
}

function offsetHead(offset) {
  return offset === 0 ? 'from' : offset === 1 ? 'to' : `${Math.round(offset * 100 * 100) / 100}%`
}

function onPick(pick) {
  state.pick = pick
  const at = currentAt()
  const instance = pick.instanceIndex
  state.lastAt = at
  if (state.wiring.at !== at || state.wiring.instance !== instance) {
    state.wiring = { at: '', instance: undefined, wiring: null }
  }
  if (state.heardMotion && state.heardMotion.at !== at) {
    state.framer = null
  }
  engine({ kind: 'selected', at })
  engine({ kind: 'wiring', at, instance })
  engine({ kind: 'read-motion', at })
  const info = motionSectionInfo()
  if (info.scanned && at) {
    engine({ kind: 'motion-scan' })
  }
  if (state.open) {
    engine({ kind: 'motion-scan' })
    motionRead(state.focus)
  }
  emitMotion()
  emitWiring()
  emitTranslations()
}

function emitWiring() {
  const rows = ['wreset']
  const pick = state.pick
  if (!pick) {
    SAY(rows)
    return
  }
  const at = currentAt()
  const instance = pick.instanceIndex
  const match = state.wiring.wiring && state.wiring.at === at && state.wiring.instance === instance
  if (!match) {
    rows.push('wire\tnone')
    SAY(rows)
    return
  }
  const wiring = state.wiring.wiring
  const link = wiring.link ?? null
  const events = Array.isArray(wiring.events) ? wiring.events : []
  const routes = Array.isArray(wiring.routes) ? wiring.routes : []
  const handled = events.find((e) => e.event === 'click') ?? null
  rows.push(['wire-main', v(at), num(instance ?? 0), bit(Boolean(link)), bit(events.length > 0), bit(Boolean(handled)), bit(link === null && handled === null), bit(routes.length > 0)].join('\t'))
  if (link) {
    rows.push([
      'wire-link', v(link.tag ?? ''), v(link.attr ?? 'href'), v(link.value ?? ''), bit(link.editable), v(link.reason ?? ''),
      bit(Boolean(link.at)), v(link.at?.file ?? ''), num(link.at?.line ?? 0), num(link.at?.col ?? 0), bit(link.newTab), bit(link.tabEditable)
    ].join('\t'))
  }
  for (const route of routes) {
    rows.push(['wire-route', v(route)].join('\t'))
  }
  for (const event of events) {
    rows.push(['wire-event', v(event.attribute), v(event.event), v(event.handler ?? 'inline'), v(event.at?.file ?? ''), num(event.at?.line ?? 0), num(event.at?.col ?? 0), v(event.at?.file ? String(event.at.file).split('/').pop() : '')].join('\t'))
  }
  SAY(rows)
}

function localeAsk() {
  const engineState = globalThis.feegaEngine ?? {}
  return { lang: state.lang || '', route: state.route || engineState.route || '/', origin: 'page' }
}

function missingLocales(row) {
  return Object.entries(row.cells ?? {}).filter(([, cell]) => !cell?.value || !cell.value.trim()).map(([locale]) => locale)
}

function reconcile(prefs, locales) {
  if (!prefs) {
    return { order: [...locales], hidden: [] }
  }
  const known = prefs.order.filter((locale) => locales.includes(locale))
  return { order: [...known, ...locales.filter((locale) => !known.includes(locale))], hidden: prefs.hidden.filter((locale) => locales.includes(locale)) }
}

function columnsShown(prefs) {
  return prefs.order.filter((locale) => !prefs.hidden.includes(locale))
}

function toggleColumn(prefs, locale) {
  if (prefs.hidden.includes(locale)) {
    return { ...prefs, hidden: prefs.hidden.filter((one) => one !== locale) }
  }
  return columnsShown(prefs).length > 1 ? { ...prefs, hidden: [...prefs.hidden, locale] } : prefs
}

function moveColumn(prefs, locale, step) {
  const from = prefs.order.indexOf(locale)
  const to = from + step
  if (from < 0 || to < 0 || to >= prefs.order.length) {
    return prefs
  }
  const order = [...prefs.order]
  order.splice(to, 0, ...order.splice(from, 1))
  return { ...prefs, order }
}

function rowsShown(rows, { query, filter, columns }) {
  const needle = query.trim().toLowerCase()
  const matches = (row) => !needle || [row.key, ...columns.map((locale) => row.cells?.[locale]?.value ?? '')].some((text) => String(text).toLowerCase().includes(needle))
  const lacking = (row) => filter === 'all' || missingLocales(row).some((locale) => columns.includes(locale))
  return rows.filter((row) => matches(row) && lacking(row))
}

function groupsOf(rows) {
  const groups = new Map()
  for (const row of rows) {
    const list = groups.get(row.group) ?? []
    list.push(row)
    groups.set(row.group, list)
  }
  return [...groups].map(([name, inside]) => ({ name, rows: inside }))
}

function rowOfCell(table, at) {
  return table.rows.find((row) => Object.values(row.cells ?? {}).some((cell) => cell.file === at.file && cell.key === at.key))?.id ?? null
}

function languageName(code) {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code
  } catch {
    return code
  }
}

function groupEnd(template, from) {
  const double = template.startsWith('{{', from)
  if (double) {
    const close = template.indexOf('}}', from + 2)
    return close < 0 ? -1 : close + 2
  }
  let depth = 0
  for (let at = from; at < template.length; at += 1) {
    depth += template[at] === '{' ? 1 : template[at] === '}' ? -1 : 0
    if (depth === 0) {
      return at + 1
    }
  }
  return -1
}

function piecesOf(template) {
  const out = []
  let text = ''
  let at = 0
  const source = String(template ?? '')
  while (at < source.length) {
    const end = source[at] === '{' ? groupEnd(source, at) : -1
    if (end < 0) {
      text += source[at]
      at += 1
      continue
    }
    out.push({ kind: 'text', text })
    out.push({ kind: 'token', text: source.slice(at, end) })
    text = ''
    at = end
  }
  out.push({ kind: 'text', text })
  return out
}

function txView() {
  const tx = state.tx
  const table = tx.table
  if (!tx.open || !table) {
    return null
  }
  const prefs = reconcile(tx.prefs, table.locales)
  tx.prefs = prefs
  const shown = columnsShown(prefs)
  const rows = rowsShown(table.rows, { query: tx.query, filter: tx.filter, columns: shown })
  const groups = groupsOf(rows)
  const missingRows = rowsShown(table.rows, { query: '', filter: 'missing', columns: shown }).length
  return { table, prefs, shown, rows, groups, missingRows }
}

function emitTranslations() {
  const tx = state.tx
  const rows = ['txreset']
  if (!tx.open || !tx.table) {
    SAY(rows)
    return
  }
  const view = txView()
  const { table, prefs, shown, rows: list, groups, missingRows } = view
  const selectedId = tx.selected ? rowOfCell(table, tx.selected) : null
  const selectedLocale = tx.selected ? (table.locales.find((locale) => table.rows.some((row) => row.cells?.[locale]?.file === tx.selected.file)) ?? null) : null
  const filters = [{ value: 'all', label: 'all' }, { value: 'missing', label: `missing${missingRows ? ` ${missingRows}` : ''}` }]
  const countText = `${list.length === table.rows.length ? table.rows.length : `${list.length} of ${table.rows.length}`} ${table.rows.length === 1 ? 'key' : 'keys'}`
  rows.push(['txmain', bit(tx.open), bit(true), v(countText), tx.query === '' ? '~' : plain(tx.query), v(tx.filter), num(list.length), num(table.rows.length), num(shown.length), num(table.locales.length), bit(tx.menu), bit(table.rows.length === 0), v(missingRows > 0 ? String(missingRows) : '')].join('\t'))
  rows.push(['txfilter', 'all', 'all', bit(tx.filter === 'all')].join('\t'))
  rows.push(['txfilter', 'missing', `missing${missingRows ? ` ${missingRows}` : ''}`, bit(tx.filter === 'missing')].join('\t'))
  for (const [index, locale] of prefs.order.entries()) {
    const visible = !prefs.hidden.includes(locale)
    rows.push(['txcol', v(locale), v(languageName(locale)), bit(visible), num(index), bit(index > 0), bit(index < prefs.order.length - 1), num(prefs.order.length)].join('\t'))
  }
  for (const locale of shown) {
    const gaps = table.rows.filter((row) => missingLocales(row).includes(locale)).length
    rows.push(['txhead', v(locale), v(languageName(locale)), num(gaps)].join('\t'))
  }
  if (!table.rows.length) {
    rows.push('txempty\tempty')
    SAY(rows)
    return
  }
  let emitted = 0
  for (const group of groups) {
    const open = !tx.closed.includes(group.name)
    rows.push(['txgroup', v(group.name), v(group.name || 'keys'), bit(open), num(group.rows.length)].join('\t'))
    emitted += 1
    if (!open) {
      continue
    }
    for (const row of group.rows) {
      const on = row.id === selectedId
      rows.push(['txrow', v(row.id), v(row.key), bit(on)].join('\t'))
      emitted += 1
      for (const locale of shown) {
        const cell = row.cells?.[locale] ?? { file: null, key: row.key, value: null }
        const missing = !cell.value || !cell.value.trim()
        const here = row.id === selectedId && locale === selectedLocale
        const cellId = `${row.id}#${locale}`
        rows.push(['txcell', v(locale), bit(Boolean(cell.file)), bit(missing), bit(here), v(cell.value ?? ''), v(cellId), num(tx.bumps[cellId] ?? 0)].join('\t'))
        const pieces = piecesOf(cell.value ?? '')
        for (let index = 0; index < pieces.length; index++) {
          const piece = pieces[index]
          const visible = piece.kind === 'token' || piece.text !== '' || index === 0 || index === pieces.length - 1
          if (!visible) {
            continue
          }
          rows.push(['txpiece', num(index), v(piece.kind), raw(piece.text), raw(`${row.key} in ${languageName(locale)}`)].join('\t'))
        }
      }
    }
  }
  if (emitted === 0) {
    rows.push(['txnorows', v(tx.filter === 'missing' && !tx.query ? 'Nothing is missing.' : `Nothing matches "${clean(tx.query)}".`)].join('\t'))
  }
  SAY(rows)
}

function openTranslations() {
  state.tx.open = true
  engine({ kind: 'translations-list', locale: localeAsk() })
  emitTranslations()
}

function txCommit(rowId, locale, index, text) {
  const table = state.tx.table
  if (!table) {
    return
  }
  const row = table.rows.find((one) => one.id === rowId)
  const cell = row?.cells?.[locale]
  if (!row || !cell) {
    return
  }
  const pieces = piecesOf(cell.value ?? '')
  const parts = pieces.map((piece) => piece.text)
  if (index < parts.length) {
    parts[index] = text
  }
  const next = parts.join('')
  if (next === (cell.value ?? '')) {
    return
  }
  state.tx.lastWrite = { row: rowId, locale, value: next }
  state.tx.bumps = { ...state.tx.bumps }
  engine({ kind: 'translation-write', cell: { row: rowId, locale, value: next }, locale: localeAsk() })
}

function hearTranslations(message) {
  state.tx.table = message.table ?? null
  if (!state.tx.table) {
    return
  }
  const asked = state.tx.lastWrite
  state.tx.lastWrite = null
  if (asked) {
    const cell = state.tx.table.rows.find((row) => row.id === asked.row)?.cells?.[asked.locale]
    if (cell && cell.value !== asked.value) {
      const id = `${asked.row}#${asked.locale}`
      state.tx.bumps = { ...state.tx.bumps, [id]: (state.tx.bumps[id] ?? 0) + 1 }
    }
  }
  state.tx.prefs = reconcile(state.tx.prefs, state.tx.table.locales)
  emitTranslations()
}

const StepKind = { Click: 'click', Submit: 'submit', Navigate: 'navigate', Input: 'input', Open: 'open', Scroll: 'scroll', Tool: 'tool', Api: 'api' }
const FlowAudience = { Human: 'human', Agent: 'agent' }
const StepStatus = { NotRun: 'not-run', Passed: 'passed', Broken: 'broken' }
const FlowMark = { None: 'none', Passed: 'passed', Broken: 'broken', Recheck: 'recheck' }
const MARK_LABELS = { none: '', passed: 'Passed', broken: 'Broken', recheck: 'Needs recheck' }
const CardDetail = { Brief: 'brief', Full: 'full' }
const RECORDED_CARD = { w: 960, h: 600 }
const PHONE_MAX_WIDTH = 600
const PHONE_CARD_W = 420
const PHONE_RADIUS_SHARE = 0.07
const RECORDED_GAP = 260
const RECORDED_ROW_GAP = 620
const RECORDED_PANEL_PAD = 56
const RECORDED_FLOW_SPACE = 200
const RECORDED_CAPTION = 200
const RECORDED_BRANCH_GAP = RECORDED_CAPTION + 200
const BRANCH_LABEL_RISE = 130
const TITLE_SHARE = 2
const HEADLESS_CARD_HEIGHT = 128
const FINDINGS_HEAD = 100
const FINDING_ROOM = 140
const VIEW_CAPTURE = -1
const FLOWS_DIR = '.feega/flows'
const EMPTY_SLUG = 'flow'
const LABEL_MAX = 40
const VALUE_MAX = 60
const MASK = '••••'
const SECRET_TYPES = new Set(['password', 'email', 'tel'])
const SECRET_NAME = /pass|email|mail|phone|tel|card|cvv|cvc|iban|ssn|secret|token/i
const ELLIPSIS = '…'
const LABELS = {
  click: (text) => `Click ${text}`,
  submit: (text) => `Submit ${text}`,
  input: (text) => `Type in ${text}`,
  open: (text) => `Open ${text}`,
  navigate: (text) => `Go to ${text}`,
  scroll: (text) => `Scroll to ${text}`,
  tool: (text) => `Call ${text}`,
  api: (text) => `Request ${text}`
}
const LOGIN_PATHS = [
  ['/login', 'exact'], ['/signin', 'exact'], ['/sign-in', 'exact'], ['/log-in', 'exact'], ['/auth', 'prefix'], ['/logout', 'exact'], ['/signout', 'exact'], ['/sign-out', 'exact'], ['/session/new', 'exact'], ['/account/login', 'exact'], ['/users/sign_in', 'exact']
]

function isLoginPath(path) {
  const normalized = String(path ?? '').toLowerCase().replace(/\/+$/, '').replace(/^\/[a-z]{2}(-[a-z]{2})?(?=\/)/, '')
  return LOGIN_PATHS.some(([p, mode]) => normalized === p || (mode === 'prefix' && normalized.startsWith(`${p}/`)))
}

function isHeadlessStep(step) {
  return step.kind === StepKind.Tool || step.kind === StepKind.Api
}

function slugOf(name) {
  const slug = String(name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return slug || EMPTY_SLUG
}

function uniqueSlug(name, taken) {
  const base = slugOf(name)
  let slug = base
  for (let n = 2; taken.includes(slug); n++) {
    slug = `${base}-${n}`
  }
  return slug
}

function imagePath(slug, index) {
  return `${slug}/${String(index + 1).padStart(2, '0')}.webp`
}

function flowImagePath(flow, index) {
  return imagePath(flow.slug, index)
}

function labelOfStep(kind, text, fallback = 'element') {
  const value = String(text ?? '').trim()
  const fn = LABELS[kind] ?? ((t) => t)
  if (kind === StepKind.Navigate) {
    return fn(value || fallback)
  }
  const shorten = value.length > LABEL_MAX ? `${value.slice(0, LABEL_MAX - 1)}${ELLIPSIS}` : value
  return fn(value ? `'${shorten}'` : fallback)
}

function maskedValue(field, value) {
  if (SECRET_TYPES.has(field?.type ?? '') || SECRET_NAME.test(field?.name ?? '')) {
    return MASK
  }
  const text = String(value ?? '')
  return text.length > VALUE_MAX ? `${text.slice(0, VALUE_MAX - 1)}${ELLIPSIS}` : text
}

function boxOf(rect, viewport) {
  if (!rect || viewport.w <= 0 || viewport.h <= 0) {
    return null
  }
  const clamp = (value) => Math.min(1, Math.max(0, value))
  const left = clamp(rect.x / viewport.w)
  const top = clamp(rect.y / viewport.h)
  const right = clamp((rect.x + rect.w) / viewport.w)
  const bottom = clamp((rect.y + rect.h) / viewport.h)
  if (right <= left || bottom <= top) {
    return null
  }
  const round = (value) => Math.round(value * 10000) / 10000
  return { x: round(left), y: round(top), w: round(right - left), h: round(bottom - top) }
}

function placement(rect, scroll, viewport) {
  const fold = viewport.w <= PHONE_MAX_WIDTH ? viewport.h : Math.min(viewport.h, (viewport.w * RECORDED_CARD.h) / RECORDED_CARD.w)
  const top = rect.y + scroll
  const needed = () => {
    if (rect.y >= 0 && rect.y + rect.h <= fold) {
      return null
    }
    const target = Math.max(0, Math.round(scroll + rect.y - fold * 0.25))
    return target === Math.round(scroll) ? null : target
  }
  const wanted = needed()
  const scrollTo = wanted !== null && scroll > 0 ? Math.min(wanted, Math.round(scroll)) : wanted
  return scrollTo === null ? { scrollTo, rect: { ...rect, y: top } } : { scrollTo, rect: { ...rect, y: top - scrollTo } }
}

function readCurrentRoute() {
  const engineState = globalThis.feegaEngine ?? {}
  return state.lastRoute || engineState.route || '/'
}

function viewportOf() {
  const frame = targetPage()
  const width = Number(frame?.offsetWidth) || Number(frame?.clientWidth) || 1440
  const height = Number(frame?.offsetHeight) || Number(frame?.clientHeight) || 900
  return { w: width, h: height }
}

function beginRecord(url, viewport, from) {
  return { start: url, viewport, screens: [], actions: [], waiting: true, ...(from ? { from } : {}) }
}

function onRecordStep(rec, action) {
  return { ...rec, actions: [...rec.actions, action.view?.image ? { ...action, view: action.view } : action], waiting: true }
}

function onRecordQuiet(rec, url, viewport, scroll) {
  let next = rec
  const last = next.screens[next.screens.length - 1]
  if (viewport && next.screens.length === 0) {
    next = { ...next, viewport }
  }
  if (!next.waiting && last?.url === url) {
    if (scroll === undefined || scroll === last.scroll) {
      return { rec: { ...next, view: undefined }, capture: null }
    }
    return { rec: { ...next, view: { scroll, image: null } }, capture: VIEW_CAPTURE }
  }
  const redirected = !next.waiting && last !== undefined
  const movedLate = next.screens.length >= 2 && next.screens[next.screens.length - 1]?.url === next.screens[next.screens.length - 2]?.url && next.actions[next.actions.length - 1]?.kind === StepKind.Click
  if (redirected && movedLate) {
    const screens = [...next.screens.slice(0, -1), { url, image: null, scroll }]
    return { rec: { ...next, screens, waiting: false }, capture: screens.length - 1 }
  }
  const actions = redirected ? [...next.actions, { kind: StepKind.Navigate, text: url, src: null, rect: null, url: last.url }] : next.actions
  const screens = [...next.screens, { url, image: null, scroll }]
  return { rec: { ...next, actions, screens, waiting: false }, capture: screens.length - 1 }
}

function onRecordImage(rec, index, data) {
  if (index === VIEW_CAPTURE) {
    return rec.view ? { ...rec, view: { ...rec.view, image: data } } : rec
  }
  return { ...rec, screens: rec.screens.map((screen, i) => (i === index ? { ...screen, image: data } : screen)) }
}

function finishRecord(rec, name, taken) {
  const shown = rec.screens.filter((screen) => screen.image !== null)
  const count = Math.min(rec.actions.length, shown.length - 1)
  if (count < 1) {
    return null
  }
  const slug = uniqueSlug(name, taken)
  const steps = []
  const images = []
  for (let i = 0; i <= count; i++) {
    const screen = shown[i]
    const action = rec.actions[i]
    const path = imagePath(slug, steps.length)
    const base = { url: screen.url, image: path }
    if (i === count) {
      steps.push({ ...base, kind: StepKind.Navigate, label: labelOfStep(StepKind.Navigate, screen.url), src: null, box: null })
      images.push({ path, data: screen.image })
      continue
    }
    const takenNow = action.view ?? screen
    const exact = action.rect !== null && action.scroll !== undefined && takenNow.scroll === action.scroll
    const planned = action.rect ? placement(action.rect, action.scroll ?? 0, rec.viewport) : null
    const seen = exact ? { scrollTo: action.view ? action.view.scroll : null, rect: action.rect } : planned
    const picture = exact ? takenNow.image : seen?.scrollTo == null ? screen.image : null
    if (seen?.scrollTo != null) {
      steps.push({ ...base, kind: StepKind.Scroll, label: labelOfStep(StepKind.Scroll, action.text), src: null, box: null, scroll: seen.scrollTo })
      images.push({ path, data: screen.image })
    }
    const own = seen?.scrollTo != null ? { url: screen.url, image: imagePath(slug, steps.length) } : base
    steps.push({ ...own, kind: action.kind, label: labelOfStep(action.kind, action.text), src: action.src, box: boxOf(seen?.rect, rec.viewport), ...(action.value === undefined ? {} : { value: action.value }), ...(action.nth === undefined ? {} : { nth: action.nth }), ...(action.text ? { name: action.text } : {}) })
    if (picture !== null) {
      images.push({ path: own.image, data: picture })
    }
  }
  return { flow: { name, slug, start: rec.start, viewport: rec.viewport, steps, ...(rec.from ? { from: rec.from } : {}) }, images }
}

async function webpOf(png) {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      canvas.getContext('2d')?.drawImage(image, 0, 0)
      const out = canvas.toDataURL('image/webp', 0.82)
      resolve(out.startsWith('data:image/webp') ? out : png)
    }
    image.onerror = () => resolve(png)
    image.src = png
  })
}

function frameCapture(frame) {
  return new Promise((resolve) => {
    const win = frame?.contentWindow
    if (!win || !frame.src) {
      resolve(null)
      return
    }
    const id = ++state.flows.captureId
    const origin = originOf(frame)
    const done = (answer) => {
      clearTimeout(timer)
      window.removeEventListener('message', heard)
      resolve(answer?.png ? `data:image/png;base64,${answer.png}` : null)
    }
    const heard = (event) => {
      if (event.source === win && event.data?.type === 'feega:captured' && event.data.id === id) {
        done(event.data)
      }
    }
    const timer = setTimeout(() => done(null), 10000)
    window.addEventListener('message', heard)
    win.postMessage({ type: 'feega:capture', id }, origin)
  })
}

async function recordCapture(index) {
  const frame = targetPage()
  const png = await frameCapture(frame)
  if (!png || !state.flows.rec) {
    return
  }
  const data = await webpOf(png)
  state.flows.rec = onRecordImage(state.flows.rec, index, data)
  emitFlows()
}

function startRecording() {
  const viewport = viewportOf()
  state.flows.rec = beginRecord(readCurrentRoute(), viewport)
  state.flows.phase = 'recording'
  postPage({ type: 'feega:record', on: true })
  emitFlows()
}

function stopRecording() {
  postPage({ type: 'feega:record', on: false })
  state.flows.phase = 'naming'
  emitFlows()
}

function discardRecording() {
  state.flows.phase = 'idle'
  state.flows.rec = null
  emitFlows()
}

function saveRecording(name) {
  const finished = state.flows.rec ? finishRecord(state.flows.rec, name, state.flows.stored) : null
  if (!finished) {
    return false
  }
  engine({ kind: 'flow-save', flow: finished.flow, images: finished.images })
  state.flows.phase = 'idle'
  state.flows.rec = null
  emitFlows()
  engine({ kind: 'flows-show' })
  return true
}

function flowMessage(message) {
  const flows = Array.isArray(message.flows) ? message.flows : []
  state.flows.loaded = flows
  state.flows.stored = flows.map((entry) => entry?.flow?.slug).filter(Boolean)
  state.flows.account = message.account !== null && message.account !== undefined
  emitFlows()
}

function loadFlowsLayout() {
  const layoutRecorded = (flows, origin, detail = CardDetail.Brief) => {
    const cards = []
    const rows = []
    const branches = []
    const all = flows.map((entry) => entry?.flow).filter(Boolean)
    const parentOf = (flow) => {
      if (!flow.from) {
        return null
      }
      const parent = all.find((one) => one.slug === flow.from.flow)
      return parent && !parent.from ? parent : null
    }
    const tops = flows.filter((loaded) => loaded?.flow && parentOf(loaded.flow) === null)
    const ID_PREFIX = { human: 'F', agent: 'A' }
    const counts = { human: 0, agent: 0 }
    const shapeOf = (viewport) => (viewport.w > 0 && viewport.w <= PHONE_MAX_WIDTH ? { w: PHONE_CARD_W, h: Math.round((PHONE_CARD_W * viewport.h) / viewport.w) } : RECORDED_CARD)
    const radiusOf = (viewport) => (viewport.w <= PHONE_MAX_WIDTH ? Math.round(PHONE_CARD_W * PHONE_RADIUS_SHARE) : null)
    const stepKey = (slug, index) => `${slug}#${index}`
    const branchColumns = (loaded) => (loaded.flow.from ? loaded.flow.from.step + loaded.flow.steps.length - 1 : loaded.flow.steps.length)
    const cardsOf = ({ loaded, first, column, top, shape, fork }, detailNow) => {
      const flow = loaded.flow
      const images = loaded.images ?? {}
      const branched = first > 0
      const allFindings = flow.findings ?? []
      return flow.steps.flatMap((step, index) => {
        if (index < first) {
          return []
        }
        const key = stepKey(flow.slug, index)
        const at = column + index - first
        const findings = allFindings.filter((item) => item.step === index)
        const headless = isHeadlessStep(step)
        const height = headless && detailNow === CardDetail.Brief ? HEADLESS_CARD_HEIGHT : shape.h
        const departure = flow.steps[0]
        const label = branched && index === first ? (step.kind === StepKind.Navigate ? departure.label : `${departure.label} then ${step.label}`) : step.label
        return [{
          key, flow: flow.slug, index, step: branched ? index : index + 1, x: origin.x + at * (shape.w + RECORDED_GAP), y: top, width: shape.w, height, label,
          url: step.url, hasImage: Boolean(images[step.image]), image: images[step.image] ?? null, status: StepStatus.NotRun, reason: '', login: isLoginPath(String(step.url ?? '').split('?')[0]),
          box: step.box ?? null, lost: step.lost ?? false, scrolls: step.kind === StepKind.Scroll, viewport: flow.viewport, fork: index === first ? fork : null,
          radius: radiusOf(flow.viewport), findings, headless, kind: step.kind, endpoint: step.endpoint ?? '', detailText: step.detail ?? ''
        }]
      })
    }
    let rowTop = origin.y
    for (const top of tops) {
      const flow = top.flow
      const audience = flow.audience ?? FlowAudience.Human
      const findings = flow.findings ?? []
      counts[audience] = (counts[audience] ?? 0) + 1
      const baseShape = shapeOf(flow.viewport)
      const allHeadless = flow.steps.length > 0 && flow.steps.every(isHeadlessStep)
      const shape = allHeadless && detail === CardDetail.Brief ? { w: baseShape.w, h: HEADLESS_CARD_HEIGHT } : baseShape
      const own = flows.filter((one) => one?.flow && parentOf(one.flow) === flow)
      const mostFindings = Math.max(0, ...flow.steps.map((_, index) => findings.filter((item) => item.step === index).length))
      const room = detail === CardDetail.Full && mostFindings > 0 ? FINDINGS_HEAD + mostFindings * FINDING_ROOM : 0
      const cardsTop = rowTop + RECORDED_ROW_GAP / TITLE_SHARE + room
      const extra = own.length * (shape.h + RECORDED_BRANCH_GAP)
      const columns = Math.max(flow.steps.length, ...own.map((branch) => branchColumns(branch)))
      const id = `${ID_PREFIX[audience]}${counts[audience]}`
      rows.push({ slug: flow.slug, id, name: flow.name, x: origin.x, y: rowTop, width: columns * shape.w + Math.max(0, columns - 1) * RECORDED_GAP, panelHeight: RECORDED_ROW_GAP / TITLE_SHARE + shape.h + RECORDED_CAPTION + RECORDED_PANEL_PAD + extra + room, audience, findingsCount: findings.length })
      cards.push(...cardsOf({ loaded: top, first: 0, column: 0, top: cardsTop, shape, fork: null }, detail))
      own.forEach((branch, order) => {
        const forkAt = branch.flow.from.step - 1
        const forkCard = cards.find((card) => card.key === stepKey(flow.slug, forkAt))
        const branchTop = cardsTop + (order + 1) * (shape.h + RECORDED_BRANCH_GAP)
        const fork = forkCard ? { key: forkCard.key, label: branch.flow.steps[0].label, box: branch.flow.steps[0].box ?? null } : null
        const drawn = cardsOf({ loaded: branch, first: 1, column: forkAt + 1, top: branchTop, shape, fork }, detail)
        cards.push(...drawn)
        branches.push({ slug: branch.flow.slug, id: `${id}.${order + 1}`, name: branch.flow.name, parent: flow.slug, x: drawn[0]?.x ?? origin.x, y: branchTop - BRANCH_LABEL_RISE, findingsCount: (branch.flow.findings ?? []).length })
      })
      rowTop += shape.h + RECORDED_ROW_GAP + RECORDED_FLOW_SPACE + extra + room
    }
    return { cards, rows, branches }
  }
  return layoutRecorded(state.flows.loaded, { x: 0, y: 0 }, CardDetail.Full)
}

function emitFlows() {
  const rows = ['flreset']
  const phase = state.flows.phase
  rows.push(['flmain', v(phase), num(state.flows.rec?.actions?.length ?? 0), bit(state.flows.account), bit(state.flows.account)].join('\t'))
  if (phase === 'recording' || phase === 'naming') {
    const rec = state.flows.rec
    rows.push(['flrec', v(rec?.start ?? ''), num(rec?.actions?.length ?? 0), num(rec?.screens?.length ?? 0), v(rec?.viewport?.w ?? 0), v(rec?.viewport?.h ?? 0)].join('\t'))
  }
  const layout = loadFlowsLayout()
  if (layout.rows.length > 0) {
    rows.push(['flhas', '1'].join('\t'))
    for (const row of layout.rows) {
      rows.push(['flrow', v(row.slug), v(row.id), v(row.name), num(row.x), num(row.y), num(row.width), num(row.panelHeight), num(row.audience === FlowAudience.Agent ? 1 : 0), num(row.findingsCount)].join('\t'))
    }
    for (const branch of layout.branches) {
      rows.push(['flbranch', v(branch.slug), v(branch.id), v(branch.name), v(branch.parent), num(branch.x), num(branch.y), num(branch.findingsCount)].join('\t'))
    }
    let cardIndex = 0
    for (const card of layout.cards) {
      rows.push(['flcard', v(card.key), v(card.flow), num(card.index), num(card.step), num(card.x), num(card.y), num(card.width), num(card.height), v(card.label), v(card.url), bit(card.hasImage), bit(card.login), bit(card.lost), bit(card.scrolls), num(card.radius === null ? -1 : card.radius), bit(card.headless), v(card.kind), v(card.endpoint), v(card.detailText), v(card.fork?.key ?? ''), num(card.findings.length)].join('\t'))
      for (const finding of card.findings) {
        rows.push(['flfind', num(cardIndex), v(finding.kind), v(finding.message), v(finding.suggestion ?? '')].join('\t'))
      }
      cardIndex += 1
    }
  }
  SAY(rows)
}

function onPageMessage(event) {
  const data = event.data
  if (!data || typeof data !== 'object') {
    return
  }
  if (data.type === 'feega:source-map:ready') {
    if (typeof data.lang === 'string') {
      state.lang = data.lang
    }
    if (typeof data.path === 'string') {
      state.route = data.path
      state.lastRoute = data.path
    }
    if (state.flows.phase === 'recording' && event.source && data.focus !== true) {
      try {
        event.source.postMessage({ type: 'feega:record', on: true }, '*')
      } catch {}
    }
    return
  }
  if (data.type === 'feega:location' && typeof data.path === 'string') {
    state.route = data.path
    state.lastRoute = data.path
    return
  }
  if (data.type === 'feega:motion:state') {
    motionLiveHeard({ animations: data.animations ?? [], time: data.time ?? 0, playing: Boolean(data.playing) })
    return
  }
  if (data.type === 'feega:step') {
    if (state.flows.phase !== 'recording' || !state.flows.rec) {
      return
    }
    const step = data.step ?? {}
    const url = step.url === undefined ? data.url : step.url
    state.flows.rec = onRecordStep(state.flows.rec, { ...step, url: routeOf(url) })
    emitFlows()
    return
  }
  if (data.type === 'feega:step:quiet') {
    if (state.flows.phase !== 'recording' || !state.flows.rec) {
      return
    }
    const url = routeOf(data.url)
    const next = onRecordQuiet(state.flows.rec, url, data.viewport, data.scroll)
    state.flows.rec = next.rec
    emitFlows()
    if (next.capture !== null) {
      void recordCapture(next.capture)
    }
  }
}

function routeOf(value) {
  const text = String(value ?? '')
  if (!text) {
    return '/'
  }
  try {
    return new URL(text, 'http://route.local').pathname + new URL(text, 'http://route.local').search
  } catch {
    return text
  }
}

function onEngineMessage(message) {
  if (!message || typeof message !== 'object') {
    return
  }
  if (message.kind === 'settings') {
    const values = message.values ?? {}
    const on = values['feegaInspect.motion'] === true || values['feegaInspect.motion'] === 'true'
    if (state.motionOn !== on) {
      state.motionOn = on
      if (on && !state.open) {
        state.open = true
        state.focus = null
        engine({ kind: 'motion-scan' })
        motionRead(state.focus)
      }
      emitMotion()
    }
    return
  }
  if (message.kind === 'motion') {
    state.model = message.model ?? { keyframes: [], uses: [] }
    emitMotion()
    return
  }
  if (message.kind === 'motion-props') {
    state.heardMotion = { at: message.at ?? '', framer: message.framer ?? null }
    if (state.pick && message.at === currentAt()) {
      state.framer = message.framer ?? null
    }
    emitMotion()
    return
  }
  if (message.kind === 'classes') {
    emitMotion()
    return
  }
  if (message.kind === 'wiring') {
    state.wiring = { at: message.at ?? '', instance: message.instance, wiring: message.wiring ?? null }
    emitWiring()
    return
  }
  if (message.kind === 'translations') {
    hearTranslations(message)
    return
  }
  if (message.kind === 'flows') {
    flowMessage(message)
    return
  }
  if (message.kind === 'edited') {
    if (message.ok === false) {
      return
    }
    return
  }
}

function dragTotal() {
  return motionTotal()
}

function dragTrack() {
  return state.drag?.trackId ? allTracks().find((t) => t.id === state.drag.trackId) ?? null : null
}

function runDragPreview(deltaPx, lane) {
  const drag = state.drag
  if (!drag) {
    return
  }
  const total = dragTotal()
  const delta = (Number(deltaPx) / Math.max(1, Number(lane))) * total
  const snapped = (ms) => Math.round(ms / 50) * 50
  if (drag.grab === 'move') {
    state.preview = { id: drag.trackId, delay: Math.max(0, snapped(drag.delay + delta)) }
  } else if (drag.grab === 'resize') {
    state.preview = { id: drag.trackId, duration: Math.max(50, snapped(drag.duration + delta)) }
  } else if (drag.grab === 'stop' && drag.duration > 0) {
    const next = Math.min(1, Math.max(0, drag.offset + delta / drag.duration))
    state.preview = { id: drag.trackId, stop: drag.stop, offset: Math.round(next / 0.01) * 0.01 }
  }
  emitMotion()
}

function endDrag() {
  const current = state.drag
  const shown = state.preview
  const track = current?.trackId ? allTracks().find((t) => t.id === current.trackId) ?? null : null
  state.drag = null
  state.preview = null
  if (!current?.trackId || !shown || !track?.use) {
    emitMotion()
    return
  }
  if (current.grab === 'stop' && shown.offset !== undefined && track.rule && !track.rule.builtin && shown.offset !== shown.stop) {
    driver.edit({ op: 'move-stop', name: track.rule.name, file: track.rule.file, from: shown.stop, to: Number(shown.offset.toFixed(2)) })
    return
  }
  const field = shown.delay !== undefined ? 'delay' : 'duration'
  const value = shown.delay ?? shown.duration
  if (value !== undefined && value !== (field === 'delay' ? track.delay : track.duration)) {
    driver.edit({ op: 'timing', use: track.use, field, value: `${value}ms` })
  }
  emitMotion()
}

function writeMotionField(field, raw) {
  const info = motionSectionInfo()
  if (info.framer) {
    engine({ kind: 'set-motion', at: info.at, ...framerWrite(field, raw) })
    return
  }
  if (info.use) {
    driver.edit({ op: 'timing', use: info.use, ...cssWrite(field, raw), target: 'transition' })
  }
}

function commitMotionNumber(field, value) {
  const info = motionSectionInfo()
  if (!info.view) {
    return
  }
  const cell = field === 'duration' ? info.view.duration : info.view.delay
  const raw = String(value ?? '')
  if (raw !== '' && Number(raw) !== cell.value && Number(raw) >= 0) {
    writeMotionField(field, raw)
  }
}

function barTiming(field, value) {
  const track = selectedTrack()
  if (track?.use) {
    driver.edit({ op: 'timing', use: track.use, field, value })
  }
}

function barKeyframe(offset, prop, value) {
  const track = selectedTrack()
  if (track?.rule) {
    driver.edit({ op: 'keyframe', name: track.rule.name, file: track.rule.file, offset: Number(offset), prop, value: String(value ?? '').trim() })
  }
}

function barStopSelect(offset) {
  const track = selectedTrack()
  if (!track) {
    return
  }
  state.selected = track.id
  state.stop = Number(offset)
  emitMotion()
}

function wireAddGo(go, target) {
  const at = currentAt()
  if (!at) {
    return
  }
  engine({ kind: 'go', at, ask: { go, target } })
}

function wireWriteHref(value) {
  const at = currentAt()
  if (!at) {
    return
  }
  engine({ kind: 'link', at, edit: { href: String(value ?? '').trim() }, instance: currentInstance() })
}

function wireWriteOpens(checked) {
  const at = currentAt()
  if (!at) {
    return
  }
  engine({ kind: 'link', at, edit: { opens: checked ? 'new-tab' : 'same-tab' }, instance: currentInstance() })
}

function command(message) {
  const cmd = message.cmd
  if (cmd === 'mp-play') {
    driver.play(!state.live.playing)
    return
  }
  if (cmd === 'mp-replay') {
    driver.replay()
    return
  }
  if (cmd === 'mp-trigger') {
    driver.trigger()
    return
  }
  if (cmd === 'mp-close') {
    openMotion(false)
    return
  }
  if (cmd === 'mp-scrub') {
    const total = motionTotal()
    driver.seek(Math.round(Math.min(total, Math.max(0, Number(message.ratio) * total))))
    return
  }
  if (cmd === 'mp-select-track') {
    state.selected = message.id
    state.stop = null
    emitMotion()
    return
  }
  if (cmd === 'mp-stop') {
    state.selected = message.id
    state.stop = Number(message.offset)
    emitMotion()
    return
  }
  if (cmd === 'mp-drag-start') {
    const track = allTracks().find((t) => t.id === message.id)
    if (!track) {
      return
    }
    state.selected = track.id
    if (message.has_stop) {
      state.stop = Number(message.stop)
    }
    state.drag = { grab: message.grab, trackId: track.id, stop: message.has_stop ? Number(message.stop) : state.stop, delay: track.delay, duration: track.duration, offset: message.has_stop ? Number(message.stop) : null }
    emitMotion()
    return
  }
  if (cmd === 'mp-drag-move') {
    runDragPreview(message.delta, message.lane)
    return
  }
  if (cmd === 'mp-drag-end') {
    endDrag()
    return
  }
  if (cmd === 'ms-write') {
    writeMotionField(message.field, message.value)
    return
  }
  if (cmd === 'ms-commit-number') {
    commitMotionNumber(message.field, message.value)
    return
  }
  if (cmd === 'ms-replay') {
    const info = motionSectionInfo()
    const replay = replayOf(Boolean(info.framer), info.framer?.trigger ?? null)
    if (replay === 'hover') {
      driver.hover(info.at)
    } else if (replay === 'reload') {
      driver.replay()
    } else {
      driver.trigger()
    }
    return
  }
  if (cmd === 'an-add') {
    addMotion(currentAt())
    return
  }
  if (cmd === 'an-select') {
    state.selected = message.id
    emitMotion()
    return
  }
  if (cmd === 'an-edit') {
    const at = sourceText(pickSource())
    const rows = rowsOf(allTracks(), at)
    openMotion(true, at)
    state.selected = rows.find((r) => r.id === state.selected)?.id ?? rows[0]?.id ?? null
    state.stop = null
    emitMotion()
    return
  }
  if (cmd === 'an-close-timeline') {
    openMotion(false)
    return
  }
  if (cmd === 'mb-timing') {
    barTiming(message.field, message.value)
    return
  }
  if (cmd === 'mb-keyframe') {
    barKeyframe(message.offset, message.prop, message.value)
    return
  }
  if (cmd === 'mb-reset') {
    barKeyframe(message.offset, SEGMENT_PROP, '')
    return
  }
  if (cmd === 'mb-addprop') {
    const prop = String(message.prop ?? '').trim()
    const value = String(message.value ?? '').trim()
    if (prop && value) {
      barKeyframe(message.offset, prop, value)
    }
    return
  }
  if (cmd === 'mb-stop') {
    barStopSelect(message.offset)
    return
  }
  if (cmd === 'mb-ease') {
    const track = selectedTrack()
    if (track) {
      driver.ease(track.id, message.offset === null || message.offset === undefined ? null : Number(message.offset), message.easing)
    }
    return
  }
  if (cmd === 'mb-open') {
    state.ui.barOpen = message.panel ?? ''
    state.ui.keyframesOpen = state.ui.barOpen === 'keyframes'
    state.ui.moreOpen = state.ui.barOpen === 'more'
    emitMotion()
    return
  }
  if (cmd === 'wire-href') {
    wireWriteHref(message.value)
    return
  }
  if (cmd === 'wire-opens') {
    wireWriteOpens(Boolean(message.checked))
    return
  }
  if (cmd === 'wire-add') {
    wireAddGo(message.go, message.target)
    return
  }
  if (cmd === 'wire-open') {
    engine({ kind: 'open', at: { file: message.file, line: Number(message.line), col: Number(message.col) } })
    return
  }
  if (cmd === 'tx-open') {
    openTranslations()
    return
  }
  if (cmd === 'tx-close') {
    state.tx.open = false
    state.tx.menu = false
    emitTranslations()
    return
  }
  if (cmd === 'tx-esc') {
    if (state.tx.menu) {
      state.tx.menu = false
    } else {
      state.tx.open = false
    }
    emitTranslations()
    return
  }
  if (cmd === 'tx-query') {
    state.tx.query = String(message.query ?? '')
    emitTranslations()
    return
  }
  if (cmd === 'tx-filter') {
    state.tx.filter = message.filter === 'missing' ? 'missing' : 'all'
    emitTranslations()
    return
  }
  if (cmd === 'tx-menu') {
    state.tx.menu = !state.tx.menu
    emitTranslations()
    return
  }
  if (cmd === 'tx-menu-close') {
    state.tx.menu = false
    emitTranslations()
    return
  }
  if (cmd === 'tx-col-toggle') {
    state.tx.prefs = toggleColumn(reconcile(state.tx.prefs, state.tx.table?.locales ?? []), message.locale)
    emitTranslations()
    return
  }
  if (cmd === 'tx-col-move') {
    state.tx.prefs = moveColumn(reconcile(state.tx.prefs, state.tx.table?.locales ?? []), message.locale, Number(message.step))
    emitTranslations()
    return
  }
  if (cmd === 'tx-group') {
    const name = String(message.name ?? '')
    state.tx.closed = state.tx.closed.includes(name) ? state.tx.closed.filter((one) => one !== name) : [...state.tx.closed, name]
    emitTranslations()
    return
  }
  if (cmd === 'tx-commit') {
    txCommit(message.row, message.locale, Number(message.index), String(message.text ?? ''))
    return
  }
  if (cmd === 'start-record') {
    startRecording()
    return
  }
  if (cmd === 'rec-stop') {
    stopRecording()
    return
  }
  if (cmd === 'rec-discard') {
    discardRecording()
    return
  }
  if (cmd === 'rec-save') {
    saveRecording(String(message.name ?? ''))
    return
  }
  if (cmd === 'rec-name') {
    return
  }
  if (cmd === 'flow-open') {
    return
  }
  if (cmd === 'flow-replay') {
    engine({ kind: 'flows-replay', slug: message.slug })
    return
  }
  if (cmd === 'flow-retake') {
    engine({ kind: 'flows-replay', slug: message.slug })
    return
  }
  if (cmd === 'flow-branch') {
    return
  }
  return false
}

function installSend() {
  if (state.wrapped) {
    return
  }
  const cur = globalThis.feegaSend
  if (typeof cur !== 'function') {
    return
  }
  state.wrapped = true
  state.baseSend = cur
  const dispatch = (json) => {
    let parsed = null
    try {
      parsed = typeof json === 'string' ? JSON.parse(json) : json
    } catch {
      parsed = null
    }
    if (parsed && parsed.kind === 'motion-ui') {
      command(parsed)
      return
    }
    if (typeof state.baseSend === 'function') {
      state.baseSend(json)
    }
  }
  globalThis.feegaSend = dispatch
}

addEventListener('feega-picked', (event) => {
  if (event.detail) {
    onPick(event.detail)
  }
})

addEventListener('feega-message', (event) => {
  onEngineMessage(event.detail)
})

addEventListener('feega-engine', () => {
  state.linked = Boolean(globalThis.feegaEngine?.linked)
  installSend()
})

window.addEventListener('message', onPageMessage)
setTimeout(installSend, 30)
