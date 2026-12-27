export {}
const say = (rows) => { globalThis.feegaSay?.('page', rows) }
const send = (message) => { globalThis.feegaSend?.(JSON.stringify(message)) }
const flag = (value) => (value ? '1' : '0')
const editable = (target) => Boolean(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable === true))
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
let canUndo = false
let canRedo = false

addEventListener('feega-message', (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  if (message.kind === 'history') {
    canUndo = Boolean(message.canUndo)
    canRedo = Boolean(message.canRedo)
    say([['history', flag(canUndo), flag(canRedo)].join('\t')])
  }
})

addEventListener('keydown', (event) => {
  if (!(event.metaKey || event.ctrlKey) || event.altKey || editable(event.target)) return
  const key = String(event.key || '').toLowerCase()
  const redo = (key === 'z' && event.shiftKey) || (!isMac && key === 'y')
  const undo = key === 'z' && !event.shiftKey
  if (!redo && !undo) return
  if (redo && !canRedo) return
  if (undo && !canUndo) return
  event.preventDefault()
  send({ kind: redo ? 'redo' : 'undo' })
})
