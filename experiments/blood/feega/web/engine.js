import { openLink } from './transport.js'

const enc = new TextEncoder()
const clean = (s) => String(s ?? '').replace(/[\t\n]+/g, ' ').trim()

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
  if (!globalThis.blood) { draining = false; setTimeout(() => { if (pending.length > 0) { draining = true; drain() } }, 25); return }
  try {
    while (pending.length > 0) write(pending.shift())
  } finally {
    draining = false
  }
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

function hear(message) {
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

let link = null
globalThis.feegaSay = (head, rows) => say([head, ...rows].join('\n'))
globalThis.feegaWire = (json) => {
  if (!link) return
  let message = json
  if (typeof json === 'string') {
    try { message = JSON.parse(json) } catch { return }
  }
  if (!message || typeof message !== 'object') return
  if (!state.linked && message.kind === 'external' && /^https?:/i.test(message.url)) {
    globalThis.open?.(message.url, '_blank', 'noopener')
    return
  }
  link.send(message)
}

link = openLink({
  onOpen() {
    state.linked = true
    state.ended = false
    send(['link\topen'])
    tell()
    link.send({ kind: 'ready' })
    link.send({ kind: 'git-branches' })
  },
  onMessage: hear,
  onClose(event) {
    state.linked = false
    reset()
    send(['link\tclosed'])
    state.ended = Boolean(event?.ended)
    tell()
  }
})
globalThis.feegaLink = link
