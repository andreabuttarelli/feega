export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const flat = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ')
const say = (rows) => { globalThis.feegaSay?.('server', rows) }

const LOOKS = {
  detecting: { dot: 'grey', label: 'Looking for a dev server' },
  installing: { dot: 'amber', label: 'Installing dependencies (first run)' },
  starting: { dot: 'amber', label: 'Starting the dev server' },
  restarting: { dot: 'amber', label: 'Restarting dev server…' },
  running: { dot: 'green', label: 'Dev server running' },
  reloading: { dot: 'amber', label: 'Reloading' },
  stopped: { dot: 'red', label: 'Dev server stopped' }
}

const SHOW_LOGS = ['show-logs']
const OWN = ['show-logs', 'change-command', 'choose-app']
const ACTIONS = {
  detecting: { own: SHOW_LOGS, attached: SHOW_LOGS },
  installing: { own: ['cancel', ...SHOW_LOGS], attached: SHOW_LOGS },
  starting: { own: SHOW_LOGS, attached: SHOW_LOGS },
  reloading: { own: SHOW_LOGS, attached: SHOW_LOGS },
  restarting: { own: SHOW_LOGS, attached: SHOW_LOGS },
  running: {
    own: ['reload-page', 'restart', 'clear-cache', 'reinstall-deps', 'stop', ...OWN],
    attached: ['reload-page', 'restart-under-feega', ...OWN]
  },
  stopped: {
    own: ['start', 'clear-cache', 'reinstall-deps', ...OWN],
    attached: ['start', ...OWN]
  }
}

const UNREACHABLE = {
  any: new Set(),
  'launch-only': new Set(['change-command', 'choose-app', 'restart-under-feega'])
}

const LABELS = {
  start: 'Start with Feega',
  restart: 'Restart app',
  stop: 'Stop now',
  'reload-page': 'Reload page',
  'clear-cache': 'Clear cache & restart',
  'reinstall-deps': 'Reinstall dependencies & restart',
  'show-logs': 'Show logs',
  'change-command': 'Change command…',
  'restart-under-feega': 'Restart under Feega',
  cancel: 'Cancel',
  'choose-app': 'Choose app…',
  'look-again': 'My app is ready'
}

const store = {
  server: 'detecting',
  reason: '',
  problem: null,
  reach: 'any',
  info: null,
  restarting: false,
  phase: '',
  stop: null,
  app_url: ''
}

const lookOf = (state) => LOOKS[state] ?? LOOKS.detecting

const valueOf = (state) => lookOf(state).label.toLowerCase().replace('dev server ', '')

const actionsOf = (state, attached, reach) => {
  const row = ACTIONS[state] ?? ACTIONS.detecting
  const list = attached ? row.attached : row.own
  const blocked = UNREACHABLE[reach] ?? UNREACHABLE.any
  return list.filter((action) => !blocked.has(action))
}

function factsOf() {
  const out = []
  const info = store.info
  if (info?.attached) out.push(['server-attached', 'Attached to a server Feega did not start.'])
  const error = store.server === 'stopped' ? store.reason || info?.lastError || '' : ''
  if (error) out.push(['server-error', error])
  if (info) {
    out.push(['server-url', info.url])
    out.push(['server-command', `${info.framework} · ${info.command}`])
    out.push(['server-port', `port ${info.port}${info.pid ? ` · PID ${info.pid}` : ''}`])
  }
  return out
}

function emitServer() {
  const look = lookOf(store.server)
  const rows = [
    ['state', store.server, look.label, look.dot, valueOf(store.server), store.reach, store.reason].map(flat).join('\t'),
    ['restart', store.restarting ? '1' : '0'].join('\t'),
    ['phase', store.phase].map(flat).join('\t')
  ]
  if (store.info) {
    const info = store.info
    rows.push(['info', info.url, info.framework, info.command, info.pid ?? '', info.port ?? '', info.attached ? 1 : 0, info.keptMinutes ?? 0].map(flat).join('\t'))
  }
  const facts = factsOf()
  rows.push(['notes', facts.length].join('\t'))
  facts.forEach(([id, text]) => rows.push(['note', id, text].map(flat).join('\t')))
  const actions = actionsOf(store.server, Boolean(store.info?.attached), store.reach)
  rows.push(['actions', actions.length].join('\t'))
  actions.forEach((action) => rows.push(['action', action, LABELS[action] ?? action].map(flat).join('\t')))
  const p = store.problem
  rows.push(
    ['problem', p ? 1 : 0, p?.sentence ?? '', p?.action?.label ?? '', p?.action?.do ?? '', p?.action?.at?.file ?? '', p?.action?.at?.line ?? '', p?.action?.at?.col ?? '', p?.action?.url ?? '']
      .map(flat)
      .join('\t')
  )
  say(rows)
}

function emitLogs(mode, lines) {
  const rows = [[mode === 'replace' ? 'logsreplace' : 'logsappend', lines.length].join('\t')]
  for (const line of lines) {
    rows.push(['log', line?.id ?? '', line?.level ?? 'info', String(line?.text ?? '').replace(/[\t\r\n]+/g, ' ')].join('\t'))
  }
  say(rows)
}

function emitStop() {
  const stop = store.stop
  if (!stop) {
    say(['devstop\t0'])
    return
  }
  const rows = [['devstop', '1', stop.headline ?? '', stop.detail ?? '', stop.action?.kind ?? '', stop.action?.label ?? ''].map(flat).join('\t')]
  const output = String(stop.output ?? '')
  if (output) {
    for (const line of output.split('\n')) rows.push(`stopline\t${line.replace(/[\t\r\n]+/g, ' ')}`)
  }
  say(rows)
}

function reset() {
  store.server = 'detecting'
  store.reason = ''
  store.problem = null
  store.reach = 'any'
  store.info = null
  store.restarting = false
  store.phase = ''
  store.stop = null
  store.app_url = ''
  say(['reset'])
}

let linked = Boolean(globalThis.feegaEngine?.linked)

addEventListener('feega-engine', () => {
  const now = Boolean(globalThis.feegaEngine?.linked)
  if (now === linked) return
  linked = now
  if (!now) reset()
})

addEventListener('feega-message', (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  if (message.kind === 'app') {
    store.app_url = clean(message.url)
    say([['app', store.app_url].join('\t')])
    return
  }
  if (message.kind === 'server') {
    store.problem = message.problem ?? null
    store.server = message.state ?? 'detecting'
    const state = store.server
    store.restarting = store.restarting ? state !== 'stopped' && state !== 'running' : state === 'restarting'
    store.reason = message.reason ?? ''
    store.reach = message.reach ?? 'any'
    store.info = message.info ?? store.info
    emitServer()
    return
  }
  if (message.kind === 'logs') {
    emitLogs(message.mode === 'replace' ? 'replace' : 'append', Array.isArray(message.lines) ? message.lines : [])
    return
  }
  if (message.kind === 'phase') {
    store.phase = message.text ?? ''
    say([['phase', store.phase].map(flat).join('\t')])
    return
  }
  if (message.kind === 'dev-stopped') {
    store.stop = message.stop ?? null
    emitStop()
  }
})

let rawSend = null

function localOp(message) {
  if (message.op === 'refresh') {
    for (const frame of document.querySelectorAll('iframe[title="Live page"]')) {
      const src = frame.getAttribute('src')
      if (src) frame.src = src
    }
  }
}

function installSend() {
  const current = globalThis.feegaSend
  if (typeof current !== 'function' || current.__bloodServer) return
  const previous = current
  const wrapped = (json) => {
    let message
    try { message = JSON.parse(json) } catch { return previous(json) }
    if (message && message.kind === 'blood-server') { localOp(message); return }
    return previous(json)
  }
  wrapped.__bloodServer = true
  rawSend = previous
  globalThis.feegaSend = wrapped
}

function editorStage() {
  const frame = globalThis.lastF
  if (!frame || !globalThis.feegaEngine?.linked) return null
  const stage = (frame.controls ?? []).find((c) => c && c.role === 0 && c.rect && c.rect[2] > 300 && c.rect[3] > 300)
  return stage ? stage.rect : null
}

function atMoreButton(event, rect) {
  const cx = rect[0] + rect[2] / 2 + 135
  const cy = rect[1] + rect[3] - 48
  return Math.abs(event.clientX - cx) <= 15 && Math.abs(event.clientY - cy) <= 15
}

addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || !event.isPrimary) return
  const rect = editorStage()
  if (!rect || !atMoreButton(event, rect)) return
  event.preventDefault()
  event.stopImmediatePropagation()
  say(['menu-toggle'])
}, true)

addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !editorStage()) return
  say(['menu-close'])
}, true)

addEventListener('wheel', (event) => {
  const frame = globalThis.lastF
  const logs = (frame?.surfaces ?? []).find((s) => s.slotId === 211 && s.visible)
  if (!logs) return
  const [x, y, w, h] = logs.rect
  if (event.clientX < x || event.clientX > x + w || event.clientY < y + 35 || event.clientY > y + h) return
  const lines = Math.max(1, Math.round(Math.abs(event.deltaY) / 17.25))
  event.preventDefault()
  event.stopImmediatePropagation()
  say([[event.deltaY > 0 ? 'logs-down' : 'logs-up', lines].join('\t')])
}, { capture: true, passive: false })

setInterval(installSend, 200)
setTimeout(installSend, 0)

const PANEL_FIRST = 200
const PANEL_LAST = 299

function serverHoles(page, panels) {
  const rect = page.getBoundingClientRect()
  const l = rect.left
  const t = rect.top
  const w = rect.width
  const h = rect.height
  if (w <= 0 || h <= 0) return ''
  const merged = panels.map((p) => p.slice())
  for (let i = 0; i < merged.length; i += 1) {
    for (let j = i + 1; j < merged.length; j += 1) {
      const [ax, ay, aw, ah] = merged[i]
      const [bx, by, bw, bh] = merged[j]
      if (ax >= bx + bw || bx >= ax + aw || ay >= by + bh || by >= ay + ah) continue
      const x = Math.min(ax, bx)
      const y = Math.min(ay, by)
      merged[i] = [x, y, Math.max(ax + aw, bx + bw) - x, Math.max(ay + ah, by + bh) - y]
      merged.splice(j, 1)
      j = i
    }
  }
  let d = `M0 0 H${w} V${h} H0 Z`
  let cut = false
  for (const [px, py, pw, ph] of merged) {
    const x0 = Math.max(px, l)
    const y0 = Math.max(py, t)
    const x1 = Math.min(px + pw, l + w)
    const y1 = Math.min(py + ph, t + h)
    if (x1 - x0 < 0.5 || y1 - y0 < 0.5) continue
    const a = x0 - l
    const b = y0 - t
    const c = x1 - l
    const e = y1 - t
    d += ` M${a} ${b} H${c} V${e} H${a} Z`
    cut = true
  }
  return cut ? `path(evenodd, "${d}")` : ''
}

function serverPageClips(list) {
  const panels = []
  for (const s of Array.isArray(list) ? list : []) {
    if (!s || s.slotId < PANEL_FIRST || s.slotId > PANEL_LAST || !s.visible) continue
    const [x, y, w, h] = s.rect
    if (w > 0 && h > 0) panels.push([x, y, w, h])
  }
  for (const page of document.querySelectorAll('.page')) {
    if (page.style.visibility === 'hidden') continue
    const next = panels.length ? serverHoles(page, panels) : ''
    if (page.style.clipPath !== next) page.style.clipPath = next
  }
}

const realPlace = globalThis.placeSurfaces
if (typeof realPlace === 'function') {
  globalThis.placeSurfaces = (list) => {
    realPlace(list)
    serverPageClips(list)
  }
}
