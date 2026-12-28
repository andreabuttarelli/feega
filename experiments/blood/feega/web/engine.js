const enc = new TextEncoder()
const clean = (s) => String(s ?? '').replace(/[\t\n]+/g, ' ').trim()
const RECONNECT_BASE_MS = 500
const RECONNECT_MAX_MS = 15000
const CONNECT_LIMIT_MS = 10000
const SOCKET_PATH = '/feega-host'

const state = { linked: false, ended: false, url: '', name: '', route: '', branch: '', routes: [] }
globalThis.feegaEngine = state

function buffer(n, fn) {
  const blood = globalThis.blood
  if (!blood) return undefined
  const p = blood.e.blood_alloc(n, 16) >>> 0
  try { return fn(p, new Uint8Array(blood.e.memory.buffer, p, n)) } finally { blood.e.blood_free(p, n) }
}

const pending = []
let draining = false

function write(text) {
  const blood = globalThis.blood
  const bytes = enc.encode(text)
  buffer(bytes.length, (p, m) => { m.set(bytes); blood.e.host_say(blood.handle, p, bytes.length) })
  blood.wake()
}

function drain() {
  if (!globalThis.blood) { setTimeout(drain, 25); return }
  draining = false
  while (pending.length > 0) write(pending.shift())
}

function say(text) {
  pending.push(text)
  if (!draining) { draining = true; drain() }
}

function send(rows) { say(['engine', ...rows].join('\n')) }
function tell() { dispatchEvent(new Event('feega-engine')) }

function reset() {
  state.url = ''
  state.name = ''
  state.route = ''
  state.branch = ''
  state.routes = []
}

function hear(text) {
  let message
  try { message = JSON.parse(text) } catch { return }
  if (!message || typeof message !== 'object') return
  dispatchEvent(new CustomEvent('feega-message', { detail: message }))
  if (message.kind === 'app') {
    state.url = clean(message.url)
    state.name = clean(message.project)
    state.route = clean(message.route)
    send([`app\t${state.url}\t${state.name}\t${state.route}`])
    tell()
  } else if (message.kind === 'routes') {
    const list = Array.isArray(message.routes) ? message.routes : []
    state.routes = list.filter((r) => r && r.dynamic === false && typeof r.route === 'string').map((r) => clean(r.route))
    send([['routes', ...state.routes].join('\t')])
    tell()
  } else if (message.kind === 'git-branches' || message.kind === 'git') {
    const branch = message.view?.branch
    if (typeof branch !== 'string') return
    state.branch = clean(branch)
    send([`branch\t${state.branch}`])
    tell()
  }
}

let socket = null
globalThis.feegaSay = (head, rows) => say([head, ...rows].join('\n'))
globalThis.feegaWire = (json) => {
  if (socket?.readyState === WebSocket.OPEN) { socket.send(json); return }
  const message = JSON.parse(json)
  if (message.kind === 'external') { globalThis.open?.(message.url, '_blank', 'noopener') }
}
let attempt = 0
let retry = 0

function schedule() {
  clearTimeout(retry)
  retry = setTimeout(connect, Math.min(RECONNECT_BASE_MS * 2 ** attempt++, RECONNECT_MAX_MS))
}

function connect() {
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
  let current
  try {
    current = new WebSocket(`${scheme}://${location.host}${SOCKET_PATH}`)
  } catch {
    schedule()
    return
  }
  socket = current
  const limit = setTimeout(() => {
    if (current.readyState !== WebSocket.OPEN) current.close()
  }, CONNECT_LIMIT_MS)
  current.addEventListener('open', () => {
    clearTimeout(limit)
    if (socket !== current) return
    attempt = 0
    state.linked = true
    state.ended = false
    send(['link\topen'])
    tell()
    current.send(JSON.stringify({ kind: 'ready' }))
    current.send(JSON.stringify({ kind: 'git-branches' }))
  })
  current.addEventListener('message', (event) => {
    if (socket === current) hear(String(event.data))
  })
  current.addEventListener('close', (event) => {
    clearTimeout(limit)
    if (socket !== current) return
    socket = null
    state.linked = false
    reset()
    send(['link\tclosed'])
    if (event.code === 4004) {
      state.ended = true
      tell()
      return
    }
    tell()
    schedule()
  })
  current.addEventListener('error', () => {})
}

connect()
