const PAGE_SEARCH = 'Search page'
const SEARCHES = ['Search everything', PAGE_SEARCH]
const RING = '2px solid #1f5eff'
const MENU_SLOT = 210
const CHECK_LABEL_H = 20
const CHECK_LABEL_GAP = 24
const CHECK_LABEL_W = 200
const MAX_DEVICE_SLOT = 3

let focused = null
let panel = null
let flowsShown = false
let pending = null

function focusPageSearch() {
  const input = [...document.querySelectorAll('input')].find((one) => one.placeholder === PAGE_SEARCH)
  if (!input) {
    focused = null
    return
  }
  if (input === focused) return
  focused = input
  input.focus()
}

const style = document.createElement('style')
style.textContent = SEARCHES.map((one) => `#access input[placeholder="${one}"]:focus-visible, #access-overlay input[placeholder="${one}"]:focus-visible { outline: ${RING} !important; outline-offset: 1px !important }`).join('\n')
document.head.append(style)

const watch = new MutationObserver(focusPageSearch)
watch.observe(document.body, { childList: true, subtree: true })
focusPageSearch()

const surface = document.getElementById('surface')
const cover = document.createElement('div')
cover.dataset.area = 'plus'
cover.style.cssText = 'position:absolute;pointer-events:none;display:none'
surface.insertBefore(cover, document.getElementById('access'))

function panelRect() {
  const surfaces = globalThis.lastF?.surfaces ?? []
  const one = surfaces.find((s) => s.slotId === MENU_SLOT && s.visible)
  if (!one) return null
  const [x, y, w, h] = one.rect
  return w > 0 && h > 0 ? { x, y, w, h } : null
}

function syncCover() {
  panel = panelRect()
  if (!panel) {
    cover.style.display = 'none'
    cover.style.pointerEvents = 'none'
    return
  }
  cover.style.display = 'block'
  cover.style.pointerEvents = 'auto'
  cover.style.left = `${panel.x}px`
  cover.style.top = `${panel.y}px`
  cover.style.width = `${panel.w}px`
  cover.style.height = `${panel.h}px`
}

function mapped(x, y) {
  if (!panel) return [x, y]
  for (const s of globalThis.lastF?.surfaces ?? []) {
    if (!s.visible || s.slotId > MAX_DEVICE_SLOT || s.slotId === MENU_SLOT) continue
    const [sx, sy, sw] = s.rect
    const bw = Math.min(sw, CHECK_LABEL_W)
    const by = sy - CHECK_LABEL_GAP
    if (x < sx || x > sx + bw || y < by || y > by + CHECK_LABEL_H) continue
    return [Math.min(sx + bw + 10, panel.x + panel.w - 24), y]
  }
  return [x, y]
}

function deflect() {
  window.dispatchEvent(new PointerEvent('pointerup', { clientX: -100, clientY: -100, pointerId: 0, bubbles: true }))
}

function send(type, source, x, y) {
  const buttons = type === 'pointerdown' ? 1 : type === 'pointerup' ? 0 : source.buttons
  surface.dispatchEvent(new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: x,
    clientY: y,
    button: type === 'pointermove' ? -1 : source.button,
    buttons,
    pointerId: source.pointerId,
    pointerType: source.pointerType || 'mouse',
    isPrimary: true,
  }))
}

cover.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return
  e.preventDefault()
  e.stopPropagation()
  deflect()
  pending = { x: e.clientX, y: e.clientY, pointerId: e.pointerId, pointerType: e.pointerType, button: e.button }
})
cover.addEventListener('pointermove', (e) => {
  if (!panel) return
  e.stopPropagation()
  const [x, y] = mapped(e.clientX, e.clientY)
  send('pointermove', e, x, y)
})
cover.addEventListener('pointerup', (e) => {
  e.preventDefault()
  e.stopPropagation()
  if (!pending || !panel || e.pointerId !== pending.pointerId) {
    pending = null
    return
  }
  const [x, y] = mapped(pending.x, pending.y)
  send('pointerdown', pending, x, y)
  deflect()
  send('pointerup', pending, x, y)
  pending = null
})
cover.addEventListener('pointercancel', (e) => {
  e.stopPropagation()
  pending = null
})

function syncFlows() {
  const open = (globalThis.lastF?.surfaces ?? []).some((s) => s.slotId === 290 && s.visible)
  if (!open || flowsShown) return
  flowsShown = true
  globalThis.feegaSay?.('plus', ['flows-tab'])
}

function tick() {
  if (!globalThis.feegaCalm?.moving()) {
    syncCover()
    syncFlows()
  }
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
