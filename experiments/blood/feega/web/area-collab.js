export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const bit = (v) => (v ? '1' : '0')
const num = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0)
const row = (...cells) => `${cells.map(clean).join('\t')}\t~`
const say = (rows) => { if (rows.length > 0) globalThis.feegaSay?.('collab', rows) }

const PEER_COLOURS = ['#e5484d', '#f76b15', '#d6a100', '#30a46c', '#0091ff', '#ff5100', '#1f5fff', '#00a2c7']
const AVATAR_COLOURS = ['#f97316', '#2563eb', '#64748b', '#fdba74', '#1e40af', '#cbd5e1', '#c2410c', '#93c5fd', '#3f3f46']
const AVATAR_FACES = 14
const AVATAR_DARK_INK = 0x111111
const AVATAR_LIGHT_INK = 0xffffff
const DARK_INK_LIMIT = 0.68
const CURSOR_MS = 50
const VIEW_MS = 100
const POINT_GONE_MS = 10000
const POINT_SWEEP_MS = 1000
const AGENT_IDLE_MS = 8000
const AGENT_LANE_PX = 34
const AGENT_NEAR_PX = 24
const AGENT_CORNER_PX = 36
const AGENT_SCALE = 0.85
const FOLLOW_SLOT = 293
const STAGE_SLOT = 100
const FIND_TIMEOUT_MS = 600
const RELOAD_DELAY_MS = 160
const FNV_OFFSET = 2166136261
const FNV_PRIME = 16777619
const HASH_BASE = 31
const CURSOR_SLOTS = { phone: 1, tablet: 2 }
const LIVE_TITLE = 'Live page'
const PEER_PREFIX = 'peer:'
const HOST_PEER = 'host'
const ARROW_PATH = 'M1 1l11 6-5 1.5L5.5 14z'
const AGENT_ARROW_PATH = 'M2 2 L2 21 L7.2 16.4 L10.6 24 L14.2 22.4 L10.8 14.9 L17.6 14.6 Z'

const colourOf = (id) => {
  let hash = 0
  for (const ch of String(id ?? '')) hash = (Math.imul(hash, HASH_BASE) + ch.charCodeAt(0)) >>> 0
  return PEER_COLOURS[hash % PEER_COLOURS.length]
}
const hexNum = (hex) => parseInt(String(hex).replace('#', ''), 16)
const lookHash = (seed) => {
  let hash = FNV_OFFSET
  for (const ch of String(seed ?? '')) hash = Math.imul(hash ^ ch.charCodeAt(0), FNV_PRIME) >>> 0
  return hash
}
const lookColour = (seed, declared) => declared || AVATAR_COLOURS[(lookHash(seed) % (AVATAR_FACES * AVATAR_COLOURS.length)) % AVATAR_COLOURS.length]
const inkOf = (hex) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > DARK_INK_LIMIT ? AVATAR_DARK_INK : AVATAR_LIGHT_INK
}
const initialsOf = (name) => String(name ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?'
const selfInitials = (email) => (email ? initialsOf(String(email).split('@')[0].split(/[._-]+/).join(' ')) : 'Y')
const selfColour = (email) => colourOf(email ?? 'self')

let shareSeen = false
let rawPeers = []
let peers = []
let rects = new Map()
let tracked = new Map()
let defs = new Map()
let agents = new Map()
let running = new Set()
let pointTimer = 0
let account = { email: '', visitor: null }
let currentRoute = ''
let viewLast
let viewWaiting = null
let viewLastAt = -Infinity
let viewTimer = 0
let lastCursorAt = 0
let cursorShown = false
let reloadTimer = 0
let overlayRaf = 0
let layers = new Map()
let styleReady = false
let located = new Map()
let findSeq = 0
let finds = new Map()

const liveFrames = () => {
  const out = new Map()
  for (const wrap of document.querySelectorAll('.page')) {
    if (wrap.classList.contains('play-page')) continue
    const iframe = wrap.querySelector('iframe')
    if (!iframe || iframe.title !== LIVE_TITLE) continue
    const shield = wrap.querySelector('.shield')
    const slot = Number(shield?.dataset.slot)
    out.set(Number.isFinite(slot) ? slot : 0, { wrap, iframe })
  }
  return out
}
const frameOf = (slot) => {
  const map = liveFrames()
  return map.get(slot) ?? map.get(0) ?? map.values().next().value ?? null
}
const geometryOf = (wrap) => {
  const iframe = wrap.querySelector('iframe')
  if (!iframe) return null
  const wr = wrap.getBoundingClientRect()
  const ir = iframe.getBoundingClientRect()
  const width = parseFloat(iframe.style.width) || 1440
  const scale = ir.width / width
  if (!scale) return null
  return { ox: ir.left - wr.left, oy: ir.top - wr.top, scale, width, height: parseFloat(iframe.style.height) || 900, rect: ir }
}
const pathOf = (href) => {
  try { return new URL(href, location.href).pathname || '/' } catch { return '/' }
}
const routePath = (value) => {
  const text = clean(value)
  if (!text) return '/'
  return text.startsWith('/') ? text : `/${text}`
}

const ensureStyle = () => {
  if (styleReady) return
  styleReady = true
  const style = document.createElement('style')
  style.id = 'collab-peer-layer-style'
  style.textContent = [
    '.collab-peer-layer{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:visible}',
    '.collab-peer-outline{position:absolute;pointer-events:none;outline:2px solid var(--collab-peer)}',
    '.collab-peer-outline .collab-peer-name{position:absolute;left:0;bottom:100%}',
    '.collab-peer-cursor{position:absolute;pointer-events:none;display:flex;align-items:flex-start;gap:2px}',
    '.collab-peer-name{padding:1px 6px;border-radius:4px;background:var(--collab-peer);color:#fff;font:600 10px "Feega Layout",system-ui,sans-serif;white-space:nowrap}',
    '.collab-agent{position:absolute;top:0;left:0;pointer-events:none;transform-origin:0 0;transition:transform 900ms cubic-bezier(.16,1,.3,1),opacity 800ms ease-out}',
    '.collab-agent.idle{opacity:0}',
    '.collab-agent .arrow{display:block;filter:drop-shadow(0 2px 4px #0006)}',
    '.collab-agent .tag{position:absolute;top:22px;left:14px;display:inline-flex;align-items:center;gap:6px;padding:3px 10px 3px 3px;border-radius:999px;background:var(--collab-agent);color:#fff;font:600 12px "Feega Layout",system-ui,sans-serif;white-space:nowrap;box-shadow:0 4px 14px #0005}',
    '.collab-agent .face{display:inline-flex;align-items:center;justify-content:center;gap:3.4px;flex:none;width:20px;height:20px;border-radius:50%;background:var(--collab-agent)}',
    '.collab-agent .face i{display:block;width:3.2px;height:4.8px;border-radius:1.6px;background:var(--collab-agent-ink)}',
    '.collab-agent .doing{font-weight:500;opacity:.85}'
  ].join('')
  document.head.append(style)
}
const layerFor = (wrap) => {
  let entry = layers.get(wrap)
  if (!entry || !entry.layer.isConnected) {
    const layer = document.createElement('div')
    layer.className = 'collab-peer-layer'
    wrap.append(layer)
    entry = { layer, nodes: new Map() }
    layers.set(wrap, entry)
  }
  return entry
}
const clearLayers = () => {
  for (const { layer } of layers.values()) layer.remove()
  layers = new Map()
}
const agentActive = (one) => one && one.pointAt && (running.has(one.seed) || [...running].some((slug) => String(slug).toLowerCase() === one.name.toLowerCase()) || Date.now() - one.pointAt < POINT_GONE_MS)
const hasOverlayWork = () => peers.length > 0 || [...agents.values()].some(agentActive)
const stopOverlay = () => {
  if (overlayRaf) { cancelAnimationFrame(overlayRaf); overlayRaf = 0 }
  clearLayers()
}
const startOverlay = () => {
  if (overlayRaf) return
  const tick = () => {
    overlayRaf = 0
    if (!hasOverlayWork()) { clearLayers(); return }
    drawOverlay()
    overlayRaf = requestAnimationFrame(tick)
  }
  overlayRaf = requestAnimationFrame(tick)
}
const cursorSlot = (peer) => {
  const size = String(peer?.view?.size ?? '').toLowerCase()
  if (CURSOR_SLOTS[size]) return CURSOR_SLOTS[size]
  if (size === 'xl') return 3
  if (size.startsWith('tablet') || size.startsWith('ipad')) return 2
  if (size.startsWith('phone') || size.startsWith('iphone') || size.startsWith('pixel')) return 1
  return 0
}
const ensureNode = (wrap, key, kind, colour, name, seen) => {
  const entry = layerFor(wrap)
  let node = entry.nodes.get(key)
  if (!node) {
    node = document.createElement('div')
    node.className = kind === 'outline' ? 'collab-peer-outline' : 'collab-peer-cursor'
    if (kind === 'cursor') {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('width', '14')
      svg.setAttribute('height', '16')
      svg.setAttribute('viewBox', '0 0 14 16')
      svg.setAttribute('aria-hidden', 'true')
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      path.setAttribute('d', ARROW_PATH)
      path.setAttribute('fill', 'var(--collab-peer)')
      path.setAttribute('stroke', '#fff')
      path.setAttribute('stroke-width', '1')
      svg.append(path)
      node.append(svg)
    }
    const label = document.createElement('span')
    label.className = 'collab-peer-name'
    node.append(label)
    entry.layer.append(node)
    entry.nodes.set(key, node)
  }
  node.style.setProperty('--collab-peer', colour)
  node.querySelector('.collab-peer-name').textContent = name
  seen.get(wrap).add(key)
  return node
}
const ensureAgentNode = (wrap, seed, info, seen) => {
  const entry = layerFor(wrap)
  const key = `agent:${seed}`
  let node = entry.nodes.get(key)
  if (!node) {
    node = document.createElement('div')
    node.className = 'collab-agent'
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('class', 'arrow')
    svg.setAttribute('width', '22')
    svg.setAttribute('height', '26')
    svg.setAttribute('viewBox', '0 0 22 26')
    svg.setAttribute('aria-hidden', 'true')
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', AGENT_ARROW_PATH)
    path.setAttribute('fill', 'var(--collab-agent)')
    path.setAttribute('stroke', '#fff')
    path.setAttribute('stroke-width', '1.6')
    path.setAttribute('stroke-linejoin', 'round')
    svg.append(path)
    const tag = document.createElement('span')
    tag.className = 'tag'
    const face = document.createElement('span')
    face.className = 'face'
    face.append(document.createElement('i'), document.createElement('i'))
    const name = document.createElement('span')
    name.className = 'name'
    const doing = document.createElement('span')
    doing.className = 'doing'
    tag.append(face, name, doing)
    node.append(svg, tag)
    entry.layer.append(node)
    entry.nodes.set(key, node)
  }
  node.style.setProperty('--collab-agent', info.colour)
  node.style.setProperty('--collab-agent-ink', hexOf(info.ink))
  node.querySelector('.name').textContent = info.name
  const doing = node.querySelector('.doing')
  doing.textContent = info.label || ''
  doing.style.display = info.label ? '' : 'none'
  seen.get(wrap).add(key)
  return node
}
const hexOf = (n) => `#${(Number(n) >>> 0).toString(16).padStart(6, '0').slice(-6)}`
const agentSelector = (point) => {
  if (point.selector) return point.selector
  if (!point.file) return ''
  return `[data-feega-src^=${JSON.stringify(`${point.file}:${point.line ? `${point.line}:` : ''}`)}]`
}
const lookKey = (point) => `${currentRoute}|${agentSelector(point)}`
const findInFrame = (iframe, selector) => new Promise((done) => {
  if (!iframe?.contentWindow || !selector) { done(null); return }
  const id = `collab-find-${++findSeq}`
  const timer = setTimeout(() => { finds.delete(id); done(null) }, FIND_TIMEOUT_MS)
  finds.set(id, { done, timer })
  try { iframe.contentWindow.postMessage({ type: 'feega:inspect', id, selector, index: 0, maxHtml: 0 }, '*') } catch { clearTimeout(timer); finds.delete(id); done(null) }
})
const requestLocate = (iframe, point, entry) => {
  const key = lookKey(point)
  if (located.get(key) !== undefined || entry.looking === key) return
  entry.looking = key
  findInFrame(iframe, agentSelector(point)).then((rect) => {
    if (entry.looking === key) entry.looking = ''
    located.set(key, rect || null)
  })
}
const drawOverlay = () => {
  ensureStyle()
  const frames = liveFrames()
  const geos = new Map()
  for (const frame of frames.values()) geos.set(frame.wrap, geometryOf(frame.wrap))
  const seen = new Map()
  for (const wrap of frames.values()) seen.set(wrap.wrap, new Set())
  const first = frames.get(0) ?? frames.values().next().value ?? null
  for (const peer of peers) {
    const colour = colourOf(peer.userId)
    const rect = rects.get(peer.userId)
    if (rect && first) {
      const geo = geos.get(first.wrap)
      if (geo) {
        const node = ensureNode(first.wrap, `outline:${peer.userId}`, 'outline', colour, peer.name ?? '', seen)
        node.style.left = `${geo.ox + num(rect.x) * geo.scale}px`
        node.style.top = `${geo.oy + num(rect.y) * geo.scale}px`
        node.style.width = `${num(rect.width) * geo.scale}px`
        node.style.height = `${num(rect.height) * geo.scale}px`
      }
    }
    if (peer.cursor) {
      const target = frames.get(cursorSlot(peer)) ?? first
      if (target) {
        const geo = geos.get(target.wrap)
        if (geo) {
          const node = ensureNode(target.wrap, `cursor:${peer.userId}`, 'cursor', colour, peer.name ?? '', seen)
          node.style.left = `${geo.ox + num(peer.cursor.x) * geo.scale}px`
          node.style.top = `${geo.oy + num(peer.cursor.y) * geo.scale}px`
        }
      }
    }
  }
  const placed = []
  if (first) {
    const geo = geos.get(first.wrap)
    for (const [seed, entry] of agents.entries()) {
      if (!entry.pointAt || !entry.last) continue
      if (!agentActive(entry)) continue
      const point = entry.last
      if ((point.place && point.place !== 'design') || (point.route && currentRoute && routePath(point.route) !== currentRoute)) continue
      if (!geo) continue
      requestLocate(first.iframe, point, entry)
      const rect = located.get(lookKey(point))
      let x = geo.width - AGENT_CORNER_PX
      let y = AGENT_CORNER_PX
      if (rect) { x = num(rect.x) + num(rect.width) / 2; y = num(rect.y) + num(rect.height) / 2 }
      while (placed.some((other) => Math.abs(other.x - x) < AGENT_NEAR_PX && Math.abs(other.y - y) < AGENT_LANE_PX)) y += AGENT_LANE_PX
      placed.push({ x, y })
      const info = { ...agentInfo(seed), label: point.label || '' }
      const node = ensureAgentNode(first.wrap, seed, info, seen)
      node.style.transform = `translate(${geo.ox + x * geo.scale}px,${geo.oy + y * geo.scale}px) scale(${AGENT_SCALE})`
      const busy = running.has(seed) || [...running].some((slug) => String(slug).toLowerCase() === info.name.toLowerCase())
      node.classList.toggle('idle', Date.now() - entry.pointAt > AGENT_IDLE_MS && !busy)
    }
  }
  for (const [wrap, entry] of [...layers.entries()]) {
    if (!wrap.isConnected) { layers.delete(wrap); continue }
    const wanted = seen.get(wrap) ?? new Set()
    for (const [key, node] of [...entry.nodes.entries()]) {
      if (wanted.has(key)) continue
      node.remove()
      entry.nodes.delete(key)
    }
    if (entry.nodes.size === 0) { entry.layer.remove(); layers.delete(wrap) }
  }
}

const pushView = () => {
  const view = { route: currentRoute || '/', kind: 'page' }
  const encoded = JSON.stringify(view)
  if (JSON.stringify(viewWaiting ?? viewLast) === encoded) return
  viewWaiting = view
  const wait = Math.max(0, viewLastAt + VIEW_MS - Date.now())
  const flush = () => {
    viewTimer = 0
    if (!viewWaiting) return
    viewLast = viewWaiting
    viewWaiting = null
    viewLastAt = Date.now()
    globalThis.feegaSend?.(JSON.stringify({ kind: 'view', at: viewLast }))
  }
  if (wait === 0) { clearTimeout(viewTimer); flush(); return }
  viewTimer ||= setTimeout(flush, wait)
}
const resetView = () => {
  clearTimeout(viewTimer)
  viewTimer = 0
  viewWaiting = null
  viewLast = undefined
}

const postPreview = (m) => {
  if (!m || typeof m !== 'object') return
  const message = m.css ? { type: 'feega:preview', source: m.at, style: m.css, state: m.state } : m.text !== undefined ? { type: 'feega:preview', source: m.at, text: m.text } : null
  if (!message) return
  for (const { iframe } of liveFrames().values()) {
    try { iframe.contentWindow?.postMessage(message, '*') } catch {}
  }
}
const scheduleReload = () => {
  clearTimeout(reloadTimer)
  reloadTimer = setTimeout(() => {
    reloadTimer = 0
    for (const { iframe } of liveFrames().values()) {
      const src = iframe.getAttribute('src')
      if (src) iframe.src = src
    }
  }, RELOAD_DELAY_MS)
}

const emitMe = () => {
  const email = account.email
  const visitor = account.visitor && typeof account.visitor === 'object' ? account.visitor : null
  say([row('me', selfInitials(email), hexNum(selfColour(email)), email ? `You · ${email}` : 'You', visitor?.role ?? '', visitor?.kind ?? '')])
}
const rectRow = (id, rect) => (rect ? row('peerrect', id, 0, num(rect.x), num(rect.y), num(rect.width), num(rect.height)) : row('peerrect', id, -1, 0, 0, 0, 0))
const emitRect = (id, rect) => {
  say([rectRow(id, rect)])
}
const peerRow = (peer) => {
  const cursor = peer.cursor && Number.isFinite(Number(peer.cursor.x)) && Number.isFinite(Number(peer.cursor.y)) ? peer.cursor : null
  const view = peer.view && typeof peer.view === 'object' ? peer.view : {}
  return row('peer', peer.userId, peer.name, peer.role, bit(peer.guest), peer.avatar || '', hexNum(colourOf(peer.userId)), peer.selection || '', bit(cursor), cursor ? num(cursor.x) : 0, cursor ? num(cursor.y) : 0, view.route || '', view.kind || '', view.size || '', view.scheme || '', view.width || 0)
}
const postTrack = (id, source) => {
  const frame = frameOf(0)
  try { frame?.iframe.contentWindow?.postMessage({ type: 'feega:track', slot: `${PEER_PREFIX}${id}`, source: source || null, index: 0 }, '*') } catch {}
}
const syncTracks = () => {
  const wanted = new Map()
  for (const peer of peers) {
    if (peer.selection) wanted.set(peer.userId, peer.selection)
  }
  for (const [id, source] of wanted) {
    if (tracked.get(id) === source) continue
    tracked.set(id, source)
    postTrack(id, source)
  }
  for (const id of [...tracked.keys()]) {
    if (wanted.has(id)) continue
    tracked.delete(id)
    postTrack(id, null)
    if (rects.delete(id)) emitRect(id, null)
  }
}
const emitPeers = () => {
  peers = rawPeers.filter((peer) => peer && typeof peer === 'object' && !(shareSeen && peer.userId === HOST_PEER))
  const rows = [row('peers', peers.length)]
  for (const peer of peers) {
    rows.push(peerRow(peer))
    const rect = rects.get(peer.userId)
    if (rect) rows.push(rectRow(peer.userId, rect))
  }
  say(rows)
  syncTracks()
  if (peers.length > 0) { pushView(); startOverlay() } else { resetView(); if (!hasOverlayWork()) stopOverlay() }
}

const agentInfo = (seed) => {
  const def = defs.get(seed)
  const name = def?.name || seed
  const provider = def?.provider || 'claude'
  const colour = lookColour(seed, def?.color)
  return { seed, name, provider, colour, ink: inkOf(colour) }
}
const ensureAgent = (seed) => {
  let one = agents.get(seed)
  if (!one) {
    one = { ...agentInfo(seed), pointAt: 0, last: null }
    agents.set(seed, one)
  }
  return one
}
const busyOf = (seed) => {
  const one = agents.get(seed)
  const info = agentInfo(seed)
  const working = new Set([...running].flatMap((slug) => [String(slug).toLowerCase(), agentInfo(slug).name.toLowerCase()]))
  if (working.has(seed.toLowerCase()) || working.has(info.name.toLowerCase())) return true
  return Boolean(one && one.pointAt && Date.now() - one.pointAt < POINT_GONE_MS)
}
const emitAgents = () => {
  const seeds = new Set([...defs.keys(), ...agents.keys(), ...running])
  const rows = [row('agents', seeds.size)]
  for (const seed of seeds) {
    const info = agentInfo(seed)
    rows.push(row('agent', seed, info.name, info.provider, hexNum(info.colour), info.ink, bit(busyOf(seed)), bit(Boolean(agents.get(seed)?.last))))
  }
  say(rows)
}
const syncAgents = () => emitAgents()
const seedOf = (agent) => {
  const key = String(agent ?? '').toLowerCase()
  for (const def of defs.values()) {
    if (String(def.slug).toLowerCase() === key || String(def.name).toLowerCase() === key) return def.slug
  }
  return String(agent ?? '')
}
const sweepPoints = () => {
  if (pointTimer) return
  pointTimer = setInterval(() => {
    emitAgents()
    const now = Date.now()
    const recent = [...agents.values()].some((one) => one.pointAt && now - one.pointAt < POINT_GONE_MS)
    if (!recent) { clearInterval(pointTimer); pointTimer = 0 }
  }, POINT_SWEEP_MS)
}
const onAgentPoint = (point) => {
  if (!point || typeof point !== 'object') return
  const placed = point.place !== undefined || point.route !== undefined || point.file !== undefined || point.selector !== undefined
  if (!placed) return
  const seed = seedOf(point.agent)
  const one = ensureAgent(seed)
  one.pointAt = Date.now()
  one.last = point
  one.looking = ''
  located.clear()
  const line = Number.isFinite(Number(point.line)) ? Number(point.line) : 0
  say([row('agentpoint', seed, point.label ?? '', point.place ?? '', point.id ?? '', point.item ?? '', point.route ?? '', point.file ?? '', line, point.selector ?? '')])
  emitAgents()
  sweepPoints()
  startOverlay()
}

const invitePreparedRows = (m) => {
  const state = m.state ?? null
  const rows = [row('invprep', bit(state), state?.repo ?? '', state?.branch ?? '', state?.site ?? '', (state?.keyNames ?? []).join('|'))]
  if (m.problem) rows.push(row('invproblem', m.problem.message ?? '', m.problem.action ?? ''))
  return rows
}
const inviteAccountRow = (m) => {
  const account = m.account ?? {}
  return [row('invaccount', bit(account.ok), account.role ?? '', account.message ?? '', account.action ?? '')]
}

addEventListener('feega-message', (event) => {
  const m = event.detail
  if (!m || typeof m !== 'object') return
  const kind = m.kind
  if (kind === 'share') { shareSeen = true; if (rawPeers.length > 0) emitPeers(); return }
  if (kind === 'peers') { rawPeers = Array.isArray(m.peers) ? m.peers : []; emitPeers(); return }
  if (kind === 'account') { account = { email: m.email ?? '', visitor: m.visitor ?? null }; emitMe(); return }
  if (kind === 'agent-defs') {
    defs = new Map()
    for (const def of m.agents ?? []) if (def?.slug) defs.set(def.slug, { slug: def.slug, name: def.name ?? def.slug, provider: def.provider ?? 'claude', color: def.color })
    for (const seed of agents.keys()) {
      const one = agents.get(seed)
      Object.assign(one, agentInfo(seed))
    }
    emitAgents()
    return
  }
  if (kind === 'ai-chats') {
    running = new Set((m.chats ?? []).filter((chat) => chat?.running && chat?.slug).map((chat) => chat.slug))
    emitAgents()
    sweepPoints()
    return
  }
  if (kind === 'agent-point') { onAgentPoint(m.point); return }
  if (kind === 'invite-prepared') { say(invitePreparedRows(m)); return }
  if (kind === 'invite-account-state') { say(inviteAccountRow(m)); return }
  if (kind === 'invite-step') {
    const report = m.report ?? {}
    say([row('invstep', report.step ?? '', report.result ?? '', report.text ?? '', report.who ?? '')])
    return
  }
  if (kind === 'invite-done') { say([row('invdone', m.studio ?? '')]); return }
  if (kind === 'patch') {
    if (m.route && routePath(m.route) !== (currentRoute || '/')) return
    postPreview(m)
    return
  }
  if (kind === 'edited') {
    if (m.ok && !m.unchanged) scheduleReload()
    return
  }
  if (kind === 'files-changed' || kind === 'reload') { scheduleReload(); return }
  if (kind === 'app') {
    currentRoute = routePath(m.route)
    if (peers.length > 0) pushView()
    return
  }
})

addEventListener('message', (event) => {
  const data = event.data
  if (!data || typeof data !== 'object') return
  if (data.type === 'feega:inspect:result') {
    const job = finds.get(data.id)
    if (!job) return
    finds.delete(data.id)
    clearTimeout(job.timer)
    job.done(data.result?.rect ?? null)
    return
  }
  if (data.type === 'feega:tracked') {
    const slot = String(data.slot ?? '')
    if (!slot.startsWith(PEER_PREFIX)) return
    const id = slot.slice(PEER_PREFIX.length)
    const rect = data.rect ?? null
    if (rect) rects.set(id, rect); else rects.delete(id)
    emitRect(id, rect)
    return
  }
  if (data.type === 'feega:source-map:ready') {
    const main = frameOf(0)
    const isMain = !main || event.source === main.iframe.contentWindow
    currentRoute = routePath(data.path ?? '/')
    if (!isMain) return
    located.clear()
    tracked.clear()
    for (const id of [...rects.keys()]) { rects.delete(id); emitRect(id, null) }
    if (peers.length > 0) { pushView(); syncTracks() }
    if (hasOverlayWork()) startOverlay()
  }
})

const sendCursor = (at) => {
  globalThis.feegaSend?.(JSON.stringify({ kind: 'cursor', at }))
}
const clearCursor = () => {
  if (!cursorShown) return
  cursorShown = false
  sendCursor(null)
}
document.addEventListener('pointermove', (event) => {
  if (!event.isTrusted) return
  const target = event.target
  const shield = target && typeof target.closest === 'function' ? target.closest('.shield') : null
  if (!shield) { clearCursor(); return }
  const wrap = shield.closest('.page')
  const iframe = wrap?.querySelector('iframe')
  if (!iframe) return
  const rect = iframe.getBoundingClientRect()
  const width = parseFloat(iframe.style.width) || 1440
  const height = parseFloat(iframe.style.height) || 900
  const scale = rect.width / width
  if (!scale) return
  const x = (event.clientX - rect.left) / scale
  const y = (event.clientY - rect.top) / scale
  if (x < 0 || y < 0 || x > width || y > height) { clearCursor(); return }
  const now = performance.now()
  if (now - lastCursorAt < CURSOR_MS) return
  lastCursorAt = now
  cursorShown = true
  sendCursor({ x, y })
}, true)
document.documentElement.addEventListener('mouseleave', clearCursor)
const surfaceRect = (slot, clipped = false) => {
  const surf = globalThis.lastF?.surfaces?.find((one) => one.slotId === slot && one.visible)
  const rect = clipped ? surf?.clip : surf?.rect
  if (!rect) return null
  const [x, y, w, h] = rect
  return { x, y, w, h }
}
const inSurface = (rect, x, y) => Boolean(rect) && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h
const pauseFollow = (event) => {
  if (!event.isTrusted) return
  const pill = surfaceRect(FOLLOW_SLOT)
  if (inSurface(pill, event.clientX, event.clientY)) return
  const stage = surfaceRect(STAGE_SLOT, true)
  const target = event.target
  const shield = target && typeof target.closest === 'function' ? target.closest('.shield') : null
  if (stage ? !inSurface(stage, event.clientX, event.clientY) : !shield) return
  say([row('followpause')])
}
addEventListener('pointerdown', pauseFollow, true)
addEventListener('wheel', pauseFollow, { capture: true, passive: true })

addEventListener('feega-engine', () => {
  if (!account.email) emitMe()
  emitAgents()
})
