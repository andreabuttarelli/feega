import { browseHistory } from './route-history.js'

export {}

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
const MOD = (e) => e.metaKey || e.ctrlKey
const STRAY = (e) => (IS_MAC ? e.ctrlKey : e.metaKey)
const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])
const LETTER_CODES = { BracketLeft: '[', BracketRight: ']', Backslash: '\\', Period: '.', Comma: ',' }
const TOAST_MS = 2400
const ZOOM_KEYS = { Equal: 'in', NumpadAdd: 'in', Minus: 'out', NumpadSubtract: 'out', Digit0: 'fit', Numpad0: 'fit' }
const SHIFT_ZOOM_KEYS = { Equal: 'in', Digit0: 'actual', Digit1: 'fit' }

const fire = (rows) => { globalThis.feegaSay?.('keys', rows) }
const send = (message) => { globalThis.feegaSend?.(JSON.stringify(message)) }
const NATIVE = Boolean(globalThis.webkit?.messageHandlers?.feega)

globalThis.feegaStage = (width, height) => fire([`stage\t${width}\t${height}`])
const windowStage = () => { if (!NATIVE && globalThis.innerWidth) { globalThis.feegaStage(globalThis.innerWidth, globalThis.innerHeight) } }
globalThis.addEventListener?.('resize', windowStage)
globalThis.addEventListener?.('feega-engine', windowStage)
const editable = (target) => Boolean(target && (EDITABLE_TAGS.has(target.tagName) || target.isContentEditable === true))

function letterOf(e) {
  if (/^[a-z]$/i.test(e.key || '')) return e.key.toLowerCase()
  if (LETTER_CODES[e.code] && !/^[a-z]$/i.test(e.key || '')) return LETTER_CODES[e.code]
  if (e.code === 'Period') return '.'
  if (e.code === 'Comma') return ','
  return String(e.key || '').toLowerCase()
}

const history = browseHistory((route) => fire([`route\t${route}`]))

function visited(route) { history.visited(route) }

function stepHistory(step) { step < 0 ? history.back() : history.forward() }

function routeOfFrame(frame) {
  if (!frame || frame.closest?.('.play-page')) return null
  try {
    const raw = frame.getAttribute('src') || ''
    if (!raw) return null
    const base = new URL(globalThis.feegaEngine?.url || location.origin)
    const url = new URL(raw, location.href)
    let path = url.pathname + url.search
    const prefix = base.pathname.endsWith('/') ? base.pathname.slice(0, -1) : base.pathname
    if (prefix && path.startsWith(prefix)) path = path.slice(prefix.length) || '/'
    if (!path.startsWith('/')) path = `/${path}`
    return path
  } catch {
    return null
  }
}

function noteFrame(frame) {
  const route = routeOfFrame(frame)
  if (route !== null) visited(route)
}

function frameLoaded(event) {
  const target = event.target
  if (target && target.tagName === 'IFRAME') noteFrame(target)
}

function playing() {
  const wrapper = document.querySelector('.play-page')
  if (!wrapper) return false
  const style = getComputedStyle(wrapper)
  const rect = wrapper.getBoundingClientRect()
  return style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0
}

function reloadFrames() {
  const frames = [...document.querySelectorAll('iframe[title="Live page"]')].filter((frame) => !frame.closest('.play-page'))
  for (const frame of frames) {
    if (!frame.src) continue
    frame.src = frame.src
  }
}

function focusComposer() {
  const inputs = [...document.querySelectorAll('#access input, #access-overlay input')].filter((input) => {
    const rect = input.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0
  })
  const asks = inputs.filter((input) => /^ask /i.test(input.placeholder || '') || input.placeholder === 'Message')
  const field = asks[asks.length - 1]
  if (!field) return false
  field.focus()
  return true
}

function askFeego() {
  if (focusComposer()) return
  fire(['chat'])
  setTimeout(focusComposer, 80)
  setTimeout(focusComposer, 240)
}

let toast = null
let toastTimer = 0

function showToast(text) {
  if (!toast) {
    toast = document.createElement('div')
    toast.setAttribute('role', 'status')
    toast.style.cssText = 'position:fixed;z-index:1000;left:64px;bottom:78px;width:300px;box-sizing:border-box;padding:10px 12px;border-radius:10px;background:#1c1c1c;border:1px solid #2e2e2e;color:#f1efe9;font:13px "Feega Layout",system-ui;box-shadow:0 8px 24px rgba(0,0,0,.45);pointer-events:none'
    document.body.append(toast)
  }
  toast.textContent = text
  toast.style.display = 'block'
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { if (toast) toast.style.display = 'none' }, TOAST_MS)
}

function onCommand(e) {
  const key = letterOf(e)
  if (key === 'z') {
    if (editable(e.target)) return false
    send({ kind: e.shiftKey ? 'redo' : 'undo' })
    return true
  }
  if (key === 'y' && !IS_MAC) {
    if (editable(e.target)) return false
    send({ kind: 'redo' })
    return true
  }
  if (key === 'k') {
    askFeego()
    return true
  }
  if (key === '[') {
    fire(['back'])
    return true
  }
  if (key === ']') {
    fire(['forward'])
    return true
  }
  if (key === 'r') {
    if (playing()) fire(['reload'])
    else reloadFrames()
    return true
  }
  if (key === '\\') {
    fire([e.shiftKey ? 'layers' : 'controls'])
    return true
  }
  if (key === '|') {
    fire(['layers'])
    return true
  }
  if (key === 'w' && !e.shiftKey) {
    showToast('Tabs are not connected in this build')
    return true
  }
  if (key === 't' && e.shiftKey) {
    showToast('Tabs are not connected in this build')
    return true
  }
  if (key === 'o' && e.shiftKey) {
    showToast('Switching projects is not connected in this build')
    return true
  }
  if (key === '.') {
    fire(['rail'])
    return true
  }
  if (key === ',') {
    fire(['settings'])
    return true
  }
  return false
}

function onBare(e, key) {
  if (e.altKey) {
    if (e.code === 'KeyS') {
      showToast('Swipes are not connected in this build')
      return true
    }
    if (e.code === 'KeyC') {
      showToast('Compare is not connected in this build')
      return true
    }
    return false
  }
  const zoom = (e.shiftKey ? SHIFT_ZOOM_KEYS : ZOOM_KEYS)[e.code]
  if (zoom) {
    fire([`zoom\t${zoom}`])
    return true
  }
  if (e.shiftKey) {
    if (key === 'i') {
      fire(['badges'])
      return true
    }
    return false
  }
  if (key === 'p') {
    fire(['mode\tpreview'])
    return true
  }
  if (key === 'd') {
    fire(['mode\tdesign'])
    return true
  }
  if (key === 'n') {
    fire(['mode\tnavigate'])
    return true
  }
  if (key === '1') {
    fire(['device\tfull'])
    return true
  }
  if (key === '2') {
    fire(['device\tdesktop'])
    return true
  }
  if (key === '3') {
    fire(['device\ttablet'])
    return true
  }
  if (key === '4') {
    fire(['device\tphone'])
    return true
  }
  return false
}

function onKeydown(e) {
  if (e.isComposing) return
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopImmediatePropagation()
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {})
      return
    }
    if (editable(e.target)) {
      e.target.blur?.()
    }
    fire(['escape'])
    return
  }
  if (STRAY(e)) return
  const typing = editable(e.target)
  const key = letterOf(e)
  if (MOD(e)) {
    if (typing && (key === 'z' || key === 'y')) return
    if (onCommand(e)) {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    return
  }
  if (typing) return
  if (onBare(e, key)) {
    e.preventDefault()
    e.stopImmediatePropagation()
  }
}

addEventListener('keydown', onKeydown, { capture: true })
addEventListener('load', frameLoaded, true)
addEventListener('feega-message', (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  if (message.kind === 'app' && typeof message.route === 'string') visited(message.route || '/')
})

function noteVisibleFrame() {
  const frame = [...document.querySelectorAll('iframe[title="Live page"]')].find((one) => !one.closest('.play-page'))
  if (frame) noteFrame(frame)
}
setTimeout(noteVisibleFrame, 60)
setTimeout(noteVisibleFrame, 800)
setTimeout(noteVisibleFrame, 2000)
const box = document.getElementById('labels')?.nextElementSibling
if (typeof MutationObserver !== 'undefined' && box) {
  new MutationObserver(noteVisibleFrame).observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] })
}
if (typeof globalThis.feegaEngine === 'object' && globalThis.feegaEngine && typeof globalThis.feegaEngine.route === 'string') visited(globalThis.feegaEngine.route || '/')
