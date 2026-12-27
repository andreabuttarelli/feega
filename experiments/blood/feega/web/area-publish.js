const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const bit = (v) => (v ? '1' : '0')
const num = (n) => (Number.isFinite(Number(n)) ? String(Math.max(0, Math.floor(Number(n)))) : '0')
const say = (rows) => { globalThis.feegaSay?.('publish', rows) }

const TEAM_POLL_MS = 4000
const DESIGN_READ_MS = 150
const LEASE_REPORT_MS = 60000
const LOST_MAX = 5
const DEPLOY_WAIT_MS = 400
const STEPS_PER_MINUTE = 60
const TWO_MINUTES = 2 * STEPS_PER_MINUTE

const store = {
  linked: false,
  content: null,
  roleAgency: true,
  drift: [],
  textDrift: [],
  designVals: new Map(),
  still: { seconds: null, because: 'idle' },
  lost: [],
  ended: false
}

let wrapped = false
let nextSend = null
let askedLink = false
let deployTimer = 0
let deployWanted = ''
let teamTimer = 0
let usedAt = -Infinity
let reportedAt = -Infinity

const KIND_WORDS = {
  text: { label: 'Text', hint: 'Headlines, paragraphs and prices' },
  link: { label: 'Links', hint: 'Where a button or link goes' },
  image: { label: 'Images', hint: 'A new picture on the page' },
  'data-write': { label: 'Data', hint: 'Rows edited in a data view' },
  'new-block': { label: 'New sections', hint: 'Adding a block to a page' }
}
const DEFAULT_POLICY = { text: 'auto', link: 'auto', image: 'approval', 'data-write': 'approval', 'new-block': 'approval' }

function timeOf(t) {
  const date = new Date(Number(t) || 0)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function shownValue(type, value) {
  const text = String(value ?? '')
  return type === 'image' ? text.split('/').pop() : text
}

function changedWhere(change) {
  let text = `${change.group ?? ''} · ${change.label ?? ''}`
  if (change.by) {
    text += ` · ${change.by}`
    if (change.time) text += `, ${timeOf(change.time)}`
  }
  return text
}

function liveNotice(state) {
  const entries = Array.isArray(state.entries) ? state.entries : []
  if (!entries.some((entry) => entry && entry.status === 'published')) return null
  if (!state.remote) return { title: 'Saved', detail: 'It goes live once the project is pushed' }
  return { title: 'Live', detail: state.site ? 'Your site updates in a minute or two' : null }
}

function policyRows(policy) {
  const source = policy && typeof policy === 'object' ? policy : {}
  return Object.keys(KIND_WORDS).map((kind) => ({ kind, decision: source[kind] ?? DEFAULT_POLICY[kind], ...KIND_WORDS[kind] }))
}

function emitRole() {
  say([['role', bit(store.roleAgency)].join('\t')])
}

function emitContent() {
  const state = store.content
  const rows = []
  if (!state) {
    rows.push(['content', '0', '', ''].join('\t'))
    rows.push(['notice', '0', '', ''].join('\t'))
    say(rows)
    return
  }
  rows.push(['content', num((state.fields ?? []).length), clean(state.base ?? ''), clean(state.deploy ?? '')].join('\t'))
  const notice = liveNotice(state)
  rows.push(['notice', bit(Boolean(notice)), clean(notice?.title ?? ''), clean(notice?.detail ?? '')].join('\t'))
  for (const entry of state.entries ?? []) {
    if (!entry) continue
    rows.push([
      'entry',
      clean(entry.id),
      clean(entry.status),
      clean(entry.text),
      clean(timeOf(entry.time)),
      clean(entry.by),
      clean(entry.commit ?? ''),
      clean(entry.branch ?? ''),
      clean(entry.note ?? '')
    ].join('\t'))
    for (const change of entry.fields ?? []) {
      if (!change) continue
      rows.push([
        'cfield',
        clean(entry.id),
        clean(changedWhere(change)),
        clean(shownValue(change.type, change.was)),
        clean(shownValue(change.type, change.now))
      ].join('\t'))
    }
  }
  for (const row of policyRows(state.policy)) {
    rows.push(['policy', row.kind, row.label, row.hint, row.decision].join('\t'))
  }
  say(rows)
}

function readBack(hash) {
  try {
    const raw = new URLSearchParams(String(hash ?? '').replace(/^#/, '')).get('back')
    const data = JSON.parse(raw ?? 'null')
    if (!data || typeof data.route !== 'string' || !data.route.startsWith('/') || !Array.isArray(data.lost)) return null
    return {
      route: data.route,
      board: typeof data.board === 'string' ? data.board : null,
      lost: data.lost.filter((one) => typeof one === 'string').slice(0, LOST_MAX + 1)
    }
  } catch {
    return null
  }
}

function emitLost() {
  const rows = ['lost']
  for (const item of store.lost) rows.push(['lostitem', clean(item)].join('\t'))
  say(rows)
}

function secondsText(seconds) {
  return seconds >= TWO_MINUTES ? `${Math.ceil(seconds / STEPS_PER_MINUTE)} minutes` : `${seconds} seconds`
}

function stillWords(seconds, because) {
  if (because === 'cap') {
    return { title: 'Team limit reached.', text: `This project goes to sleep in ${secondsText(seconds)}. Feega saves your work first.`, canStay: false }
  }
  return { title: 'Still there?', text: `Your project goes to sleep in ${seconds} seconds.`, canStay: true }
}

function emitStill() {
  const seconds = store.still.seconds
  if (seconds === null || seconds === undefined) {
    say([['still', '0', '', '', '0'].join('\t')])
    return
  }
  const words = stillWords(seconds, store.still.because)
  say([['still', '1', clean(words.title), clean(words.text), bit(words.canStay)].join('\t')])
}

function emitEnded() {
  say([['ended', bit(store.ended)].join('\t')])
}

function cssHex(value) {
  const text = String(value ?? '').trim()
  if (!text) return ''
  if (/^#[0-9a-f]{6}$/i.test(text)) return text.toLowerCase()
  if (/^#[0-9a-f]{3}$/i.test(text)) return '#' + [...text.slice(1)].map((c) => c + c).join('').toLowerCase()
  try {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''
    ctx.fillStyle = '#000000'
    ctx.fillStyle = text
    const out = String(ctx.fillStyle ?? '')
    if (/^#[0-9a-f]{6}$/i.test(out)) return out.toLowerCase()
    const rgb = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/i.exec(out)
    if (rgb) return '#' + [rgb[1], rgb[2], rgb[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('')
  } catch {
    return ''
  }
  return ''
}

function paintOf(style) {
  const token = String(style?.token ?? '')
  let value = style?.value
  const known = store.designVals.get(token)
  if (known) value = known
  if (typeof value === 'string' && /^var\(--/.test(value.trim())) {
    const name = value.trim().slice(4, -1).trim()
    const found = store.designVals.get(name) ?? store.designVals.get(name.replace(/^--/, '--'))
    if (found) value = found
  }
  return cssHex(value) || cssHex(style?.value)
}

function emitDrifts() {
  const rows = []
  const styles = []
  for (const style of store.drift ?? []) if (style) styles.push({ scope: 'colour', style })
  for (const style of store.textDrift ?? []) if (style) styles.push({ scope: 'text', style })
  rows.push(['drifts', num(styles.length)].join('\t'))
  for (const { scope, style } of styles) {
    rows.push(['dstyle', clean(scope), clean(style.token), clean(style.value ?? ''), clean(scope === 'colour' ? paintOf(style) : '')].join('\t'))
    for (const o of style.occurrences ?? []) {
      if (!o) continue
      rows.push(['docc', clean(o.file), num(o.line), num(o.col), clean(o.literal), clean(o.replacement)].join('\t'))
    }
    for (const o of style.excepted ?? []) {
      if (!o) continue
      rows.push(['dexc', clean(o.file), num(o.line), num(o.col), clean(o.literal), clean(o.replacement)].join('\t'))
    }
  }
  say(rows)
}

function sendMessage(message) {
  const fn = typeof globalThis.feegaSend === 'function' ? globalThis.feegaSend : nextSend
  if (typeof fn === 'function') fn(JSON.stringify(message))
}

function sendDeploy(value) {
  if (!store.content) return
  const message = { kind: 'content-policy', policy: store.content.policy }
  if (value !== store.content.base) message.deploy = value
  sendMessage(message)
}

function localOp(message) {
  const op = String(message.op ?? '')
  if (op === 'deploy') {
    deployWanted = String(message.deploy ?? '')
    clearTimeout(deployTimer)
    deployTimer = setTimeout(() => {
      if (store.content) sendDeploy(deployWanted)
    }, DEPLOY_WAIT_MS)
    return
  }
  if (op === 'deploy-now') {
    deployWanted = String(message.deploy ?? '')
    clearTimeout(deployTimer)
    sendDeploy(deployWanted)
    return
  }
  if (op === 'see-shared') {
    try {
      const top = globalThis.top ?? globalThis
      top.location.assign('/')
    } catch {
      try { location.assign('/') } catch { return }
    }
  }
}

function install() {
  if (wrapped) return
  const current = globalThis.feegaSend
  if (typeof current !== 'function' || current.__bloodPublish) return
  wrapped = true
  nextSend = current
  const wrappedFn = (json) => {
    let message = null
    try { message = JSON.parse(json) } catch { message = null }
    if (message && message.kind === 'publish-local') {
      localOp(message)
      return
    }
    if (message && message.kind === 'stay') {
      store.still.seconds = null
      emitStill()
    }
    if (typeof nextSend === 'function') nextSend(json)
  }
  wrappedFn.__bloodPublish = true
  globalThis.feegaSend = wrappedFn
}

function stayNow() {
  if (store.still.seconds === null || store.still.because === 'cap') return
  store.still.seconds = null
  emitStill()
  sendMessage({ kind: 'stay' })
}

function touched() {
  stayNow()
}

function syncTeamPoll() {
  clearInterval(teamTimer)
  teamTimer = 0
  if (!store.content?.team) return
  teamTimer = setInterval(() => {
    if (store.linked) sendMessage({ kind: 'content' })
  }, TEAM_POLL_MS)
}

function askContent() {
  if (askedLink) return
  askedLink = true
  sendMessage({ kind: 'content' })
  setTimeout(() => {
    if (store.linked) sendMessage({ kind: 'design-read' })
  }, DESIGN_READ_MS)
}

function onEngine() {
  const linked = Boolean(globalThis.feegaEngine?.linked)
  if (linked && !store.linked) {
    store.linked = true
    askedLink = false
    askContent()
  } else if (!linked) {
    store.linked = false
    askedLink = false
  }
  const ended = Boolean(globalThis.feegaEngine?.ended)
  if (ended !== store.ended) {
    store.ended = ended
    emitEnded()
  }
}

function use() {
  usedAt = Date.now()
}

function leaseTick() {
  const at = Date.now()
  if (usedAt <= reportedAt || at - reportedAt < LEASE_REPORT_MS) return
  reportedAt = at
  sendMessage({ kind: 'active' })
}

addEventListener('feega-message', (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  if (message.kind === 'content-state') {
    store.content = message.state ?? null
    emitContent()
    syncTeamPoll()
    return
  }
  if (message.kind === 'drift') {
    store.drift = Array.isArray(message.styles) ? message.styles : []
    emitDrifts()
    return
  }
  if (message.kind === 'text-drift') {
    store.textDrift = Array.isArray(message.styles) ? message.styles : []
    emitDrifts()
    return
  }
  if (message.kind === 'design') {
    const vals = new Map()
    for (const item of Array.isArray(message.items) ? message.items : []) {
      if (item && typeof item.token === 'string' && typeof item.value === 'string') vals.set(item.token, item.value)
    }
    store.designVals = vals
    if ((store.drift ?? []).length || (store.textDrift ?? []).length) emitDrifts()
    return
  }
  if (message.kind === 'account') {
    const role = message.visitor?.role
    store.roleAgency = role !== 'client'
    emitRole()
    return
  }
  if (message.kind === 'still-there') {
    const seconds = message.seconds === null || message.seconds === undefined ? null : Number(message.seconds)
    store.still.seconds = Number.isFinite(seconds) ? seconds : null
    store.still.because = message.because ?? 'idle'
    emitStill()
  }
})

addEventListener('feega-engine', onEngine)
for (const name of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'feega:use']) {
  addEventListener(name, use, { passive: true, capture: true })
}
addEventListener('pointerdown', touched, { passive: true, capture: true })
addEventListener('keydown', touched, { passive: true, capture: true })
setInterval(leaseTick, 5000)
setTimeout(() => { store.lost = readBack(location.hash)?.lost ?? [] }, 0)

let booted = false
function boot() {
  if (booted) return
  if (typeof globalThis.feegaSay !== 'function') {
    setTimeout(boot, 40)
    return
  }
  booted = true
  install()
  store.lost = readBack(location.hash)?.lost ?? []
  emitRole()
  emitLost()
  emitStill()
  emitEnded()
  if (store.content) emitContent()
  if ((store.drift ?? []).length || (store.textDrift ?? []).length) emitDrifts()
  onEngine()
}
setTimeout(boot, 20)
setInterval(() => {
  if (wrapped) return
  install()
}, 120)
