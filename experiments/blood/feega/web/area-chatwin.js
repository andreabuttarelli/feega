export {}

const KEY_PREFIX = 'feega.chatwin.'
const WIDTH_PREFIX = 'feega.chat.width.'
const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()

let project = ''
let booted = false
let installed = false
let picked = ''

const say = (rows) => {
  globalThis.feegaSay?.('chatwin', rows)
}

const storageKey = () => `${KEY_PREFIX}${project || 'project'}`

const widthKey = () => `${WIDTH_PREFIX}${project || 'project'}`

function savedWidth() {
  try {
    return Number(localStorage.getItem(widthKey())) || 0
  } catch {
    return 0
  }
}

function saveWidth(px) {
  if (!(px > 0)) { return }
  try {
    localStorage.setItem(widthKey(), String(px))
  } catch {
    return
  }
}

function readState() {
  try {
    const raw = localStorage.getItem(storageKey())
    if (!raw) return null
    const saved = JSON.parse(raw)
    if (!saved || typeof saved !== 'object') return null
    if (![saved.x, saved.y, saved.w, saved.h].every((value) => typeof value === 'number' && Number.isFinite(value))) return null
    return saved
  } catch {
    return null
  }
}

function sendView() {
  if (window.innerWidth <= 1) { return }
  const row = ['view', window.innerWidth, window.innerHeight].join('\t')
  say([row])
}

function sendState() {
  const saved = readState()
  const side = saved?.side === 'right' ? 'right' : 'left'
  const floating = saved?.floating ? 1 : 0
  const shrunk = saved?.shrunk ? 1 : 0
  const x = saved ? saved.x : -1
  const y = saved ? saved.y : -1
  const w = saved ? saved.w : 360
  const h = saved ? saved.h : 480
  say([['state', side, floating, shrunk, x, y, w, h, savedWidth()].join('\t')])
}

function save(message) {
  if (message.picked !== undefined) {
    picked = String(message.picked)
    return
  }
  saveWidth(Math.round(Number(message.dock)))
  if (message.side === undefined) { return }
  const state = {
    side: message.side === 'right' ? 'right' : 'left',
    floating: Boolean(Number(message.floating)),
    shrunk: Boolean(Number(message.shrunk)),
    x: Number(message.x) || 0,
    y: Number(message.y) || 0,
    w: Number(message.w) || 360,
    h: Number(message.h) || 480,
  }
  try {
    localStorage.setItem(storageKey(), JSON.stringify(state))
  } catch {
    return
  }
}

function install() {
  if (installed) return
  const current = globalThis.feegaSend
  if (typeof current !== 'function' || current.__chatwin) return
  const previous = current
  const wrapped = (json) => {
    try {
      const message = JSON.parse(json)
      if (message && message.kind === 'chatwin') {
        save(message)
        return
      }
    } catch {}
    return previous(json)
  }
  wrapped.__chatwin = true
  installed = true
  globalThis.feegaSend = wrapped
}

function boot() {
  if (booted) return
  if (!globalThis.feegaSay || !globalThis.blood) { setTimeout(boot, 30); return }
  booted = true
  install()
  sendView()
  sendState()
}

setTimeout(boot, 30)
setTimeout(install, 300)
setTimeout(install, 1000)

addEventListener('resize', () => {
  if (booted) sendView()
})

addEventListener('copy', (event) => {
  const field = document.activeElement?.matches?.('input, textarea, [contenteditable]')
  if (!picked || field || String(document.getSelection() ?? '')) { return }
  event.clipboardData.setData('text/plain', picked)
  event.preventDefault()
})

addEventListener('feega-engine', () => {
  install()
})

addEventListener('feega-message', (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  if (message.kind !== 'app') return
  const name = clean(message.project)
  if (name === project) return
  project = name
  if (booted) {
    sendView()
    sendState()
  }
})
