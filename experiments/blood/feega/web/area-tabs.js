const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const say = (rows) => { if (rows.length) globalThis.feegaSay?.('tabs', rows) }
const measure = document.createElement('canvas').getContext('2d')
const KINDS = [
  ['designs', 'designs'],
  ['flows', 'app flows'],
  ['boards', 'boards'],
  ['system', 'design system'],
  ['data', 'data'],
  ['changes', 'changes']
]
let route = '/'
let sent = ''

function routeTitle(path) {
  const r = clean(path)
  if (!r || r === '/') return 'home'
  const last = r.split('/').filter(Boolean).pop() ?? ''
  if (!last) return 'home'
  return last.replace(/[-_]/g, ' ').toLowerCase()
}

function textWidth(text) {
  if (!measure) return 0
  measure.font = '400 13px "Feega Layout", system-ui, sans-serif'
  return measure.measureText(text).width
}

function emit() {
  const title = routeTitle(route)
  const rows = [`page\t${clean(title)}\t${textWidth(title).toFixed(2)}`]
  for (const [kind, label] of KINDS) rows.push(`label\t${kind}\t${textWidth(label).toFixed(2)}`)
  const key = rows.join('|')
  if (key === sent || !globalThis.feegaSay) return
  sent = key
  say(rows)
}

addEventListener('feega-message', (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  if (message.kind === 'app') {
    route = typeof message.route === 'string' ? message.route : '/'
    emit()
  } else if (message.kind === 'routes') {
    emit()
  }
})

document.fonts?.ready?.then(emit)

export {}
