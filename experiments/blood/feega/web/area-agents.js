export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const esc = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\r/g, '\\r').replace(/\n/g, '\\n')
const bit = (v) => (v ? '1' : '0')
const num = (n) => (typeof n === 'number' && Number.isFinite(n) ? String(n) : '0')
const row = (...cells) => cells.join('\t')
const say = (rows) => { if (rows.length && globalThis.feegaSay) globalThis.feegaSay('agents', rows) }

const FEEGA_AGENT = 'feega'
const WELL_KNOWN = ['claude', 'codex', 'gemini', 'cursor', 'copilot']
const PREFERENCE = ['claude', 'codex', 'opencode', 'gemini', 'antigravity', 'cursor', 'copilot', 'kimi']
const MAX_IMPORT_BYTES = 10 * 1024 * 1024
const FILE_ACCEPT = '.json,.md,.markdown,.txt'
const SAVE_DELAY_MS = 350
const MEM_DELAY_MS = 350
const POLL_MS = 3000
const PLUGIN_DOCS_URL = 'https://docs.feega.app/integrations/plugins/'

const PERMISSION_WORDS = {
  selection: 'See which element you select',
  source: 'Read the source file of the selected element',
  project: 'Read facts about your project (TypeScript, public folder)',
  'edit.style': 'Change the styles of elements in your code',
  'edit.attributes': 'Change attributes of elements in your code',
  'edit.insert': 'Add new elements and component files to your code',
  'edit.dependency': 'Add packages to your package.json',
  'edit.asset': 'Add files to your project assets',
  'file.pick': 'Ask you to pick a file from your computer'
}

const BUILTIN = [
  { id: 'feega.blobs', name: 'Blobs', version: '1.0.0', grants: ['selection', 'edit.insert', 'edit.attributes'], hosts: [] },
  { id: 'feega.mesh-gradient', name: 'Mesh gradient', version: '1.0.0', grants: ['selection', 'edit.style'], hosts: [] },
  { id: 'feega.object-3d', name: '3D object', version: '1.0.0', grants: ['selection', 'project', 'edit.insert', 'edit.attributes', 'edit.dependency', 'edit.asset', 'file.pick'], hosts: [] },
  { id: 'feega.shadergradient', name: 'ShaderGradient', version: '1.0.0', grants: ['selection', 'source', 'project', 'edit.attributes', 'edit.insert', 'edit.dependency'], hosts: [] },
  { id: 'feega.lucide-icons', name: 'Lucide icons', version: '1.0.0', grants: ['project', 'edit.insert'], hosts: ['cdn.jsdelivr.net', 'unpkg.com'] },
  { id: 'feega.brand-logos', name: 'Brand logos', version: '1.0.0', grants: ['project', 'edit.insert'], hosts: ['cdn.jsdelivr.net', 'unpkg.com'] },
  { id: 'feega.gradient-presets', name: 'Gradient presets', version: '1.0.0', grants: ['selection', 'edit.style'], hosts: [] },
  { id: 'feega.phosphor-icons', name: 'Phosphor icons', version: '1.0.0', grants: ['project', 'edit.insert'], hosts: ['cdn.jsdelivr.net', 'unpkg.com'] },
  { id: 'feega.post-shader', name: 'Post shader', version: '1.0.0', grants: ['selection', 'edit.attributes'], hosts: [] },
  { id: 'feega.heroicons', name: 'Heroicons', version: '1.0.0', grants: ['project', 'edit.insert'], hosts: ['cdn.jsdelivr.net', 'unpkg.com'] }
]

const SOURCES = {
  'feega.mesh-gradient': { summary: 'Drag colour points over an element and get a plain CSS mesh gradient.', credit: null, icon: 'mesh-gradient', description: 'Select an element and add a mesh gradient. Four colour points appear over the preview: drag them to move them, pick one to change its colour, and set how far each colour spreads. The result is plain CSS, stacked radial gradients written to the same place a manual edit would go, and Undo reverts it in one step.' },
  'feega.object-3d': { summary: 'Add a cube, sphere, torus knot, 3D text or a .glb model and edit its material and lights.', credit: null, icon: 'object-3d', description: 'Add a cube, sphere, torus knot, 3D text or your own .glb model to the selected element. Feega writes a small scene component and the three.js code into your project, adds the dependency, and lets you change material, lights, rotation and colour from the right bar. Everything is one undoable step you can review in Changes.' },
  'feega.lucide-icons': { summary: 'Search the Lucide icon set and insert an icon with the size, stroke and colour you want.', credit: 'Built on Lucide · ISC', icon: 'lucide', description: 'Select an element, search the Lucide set of over 2,000 icons, pick one and set its size, stroke width and colour. Feega inserts it as a small component with the SVG inline, or, when the project already uses lucide-react, lucide-svelte or lucide-vue-next, as a component of that library. Nothing is added to package.json. Icons are downloaded from jsDelivr (unpkg as fallback) the first time they are shown, so the first use needs internet. One undoable step. Lucide is released under the ISC licence, Copyright Lucide Contributors (lucide.dev).' },
  'feega.brand-logos': { summary: 'Search over 3,000 brand logos and insert one as inline SVG in its brand colour or yours.', credit: 'Built on Simple Icons · CC0', icon: 'brand-logos', description: 'Select an element, search over 3,000 brand logos, pick one and set its size and whether it keeps the official brand colour or follows the text colour. Feega inserts it as a small component with the SVG inline and an accessible title. Nothing is added to package.json. Logos are downloaded from jsDelivr (unpkg as fallback) the first time they are shown, so the first use needs internet. One undoable step. Logo shapes come from Simple Icons (CC0). The logos are trademarks of their owners: brand guidelines apply to how you use them.' },
  'feega.gradient-presets': { summary: 'Pick a subtle linear, radial or conic gradient from a curated gallery and apply it as a background.', credit: null, icon: 'gradient-presets', description: 'Select an element and click a gradient from a gallery of 36 subtle, modern presets: linear, radial and conic. It is applied as the element background image, written as plain CSS in the same place a manual style edit goes. One undoable step. Remove gradient resets the background image.' },
  'feega.phosphor-icons': { summary: 'Search the Phosphor icon set in six weights and insert an icon with the size and colour you want.', credit: 'Built on Phosphor Icons · MIT', icon: 'phosphor', description: 'Select an element, search the Phosphor set of over 1,500 icons by name or tag, choose a weight (thin, light, regular, bold, fill or duotone), size and colour, and insert it. Feega writes a small component with the SVG inline, or, when the project already uses @phosphor-icons/react or @phosphor-icons/vue, a component of that library with the weight as a prop. Nothing is added to package.json. Icons are downloaded from jsDelivr (unpkg as fallback) the first time they are shown, so the first use needs internet. One undoable step. Phosphor Icons are released under the MIT licence, Copyright Phosphor Icons.' },
  'feega.heroicons': { summary: 'Search Heroicons in outline, solid, mini and micro styles and insert one with your size and colour.', credit: 'Built on Heroicons · MIT', icon: 'heroicons', description: 'Select an element, search the 324 Heroicons, choose a style (outline, solid, mini or micro), size and colour, and insert it. Feega writes a small component with the SVG inline, or, when the project already uses @heroicons/react or @heroicons/vue, a component of that library, sized with width and height. Nothing is added to package.json. Icons are downloaded from jsDelivr (unpkg as fallback) the first time they are shown, so the first use needs internet. One undoable step. Heroicons are released under the MIT licence, Copyright Tailwind Labs, Inc.' },
  'feega.shadergradient': { summary: 'Insert a ShaderGradient background and edit its type, colours, grain and motion props.', credit: 'Built on ShaderGradient · MIT', icon: 'shadergradient', description: 'Select an element and add a ShaderGradient background, or select one that already holds a ShaderGradient and edit its type, colours, animation, grain, light and camera from the right bar. Feega adds the @shadergradient/react, @react-three/fiber and three packages to package.json when they are missing and writes a small component into your project. One undoable step you can review in Changes. ShaderGradient is released under the MIT licence. This plugin is a community plugin, not made or endorsed by ShaderGradient.' },
  'feega.blobs': { summary: 'Add smooth blob shapes as inline SVG and edit their shape, gradient and animation.', credit: null, icon: 'blobs', description: 'Add a blob to the selected element: one inline SVG with a smooth closed path and its own gradient. Select it to change the shape (shuffle, points, irregularity), the gradient (linear or radial, two or three colours, angle), the animation (morph or drift, with a speed) and an optional blur, all from the right bar. The settings are stored as data attributes on the svg and the path is regenerated from them. Animation is plain CSS and SMIL, honours reduced motion and needs no script in your app. Works in Svelte, React, Vue, Astro and plain HTML. One undoable step.' }
}

const state = {
  defs: [],
  agents: [],
  credits: null,
  chats: [],
  found: [],
  ignored: [],
  asked: true,
  memories: {},
  tools: {},
  sessions: null,
  plugins: null,
  pluginInstall: false,
  apps: null,
  lastFilter: { search: '', category: 'all' },
  activeChat: null,
  activeAgent: null,
  activeSlug: '',
  hasItems: false,
  connectorsOpen: false,
  providerOpen: false,
  importOpen: false
}

let rawSend = null
let wrapped = false
let linked = false
let initialized = false
let pollTimer = 0
const saveTimers = new Map()
const pendingSaves = new Map()
const memTimers = new Map()
const pendingMem = new Map()

function wordsOf(manifest) {
  const out = []
  for (const grant of manifest.grants ?? []) out.push(PERMISSION_WORDS[grant] ?? grant)
  for (const host of manifest.hosts ?? []) out.push(`Send requests to ${host}`)
  return out
}

function pluginRows() {
  const builtinIds = new Set(BUILTIN.map((one) => one.id))
  const catalog = state.plugins
  const disabled = new Set(catalog?.disabled ?? [])
  const rows = []
  for (const manifest of BUILTIN) {
    rows.push({ id: manifest.id, name: manifest.name, version: manifest.version, enabled: !disabled.has(manifest.id), words: wordsOf(manifest), badges: [], removable: false })
  }
  for (const plugin of catalog?.plugins ?? []) {
    if (builtinIds.has(plugin.id)) continue
    const kind = plugin.origin === 'installed' ? 'installed' : plugin.origin === 'dev' ? 'dev' : 'project'
    const badges = kind === 'installed' ? ['Not reviewed'] : kind === 'dev' ? ['Dev', 'Not reviewed'] : ['Project', 'Not reviewed']
    rows.push({ id: plugin.id, name: plugin.name, version: plugin.version, enabled: plugin.enabled, words: plugin.words ?? [], badges, removable: kind === 'installed' })
  }
  return rows
}

function emitPlugins() {
  const rows = [`plugins\t${bit(state.pluginInstall)}`]
  for (const item of pluginRows()) {
    const source = SOURCES[item.id]
    const labels = !source ? ['Community'] : source.credit ? ['Community', 'Unofficial'] : ['By Feega']
    rows.push(row('plugincard', esc(item.id), esc(item.name), esc(item.version), bit(item.enabled), bit(item.removable), esc(item.badges.join(' | ')), esc(labels.join(' | ')), esc(item.words.join(' | ')), esc(source?.summary ?? ''), esc(source?.description ?? ''), esc(source?.credit ?? ''), esc(source?.icon ?? '')))
  }
  for (const problem of state.plugins?.problems ?? []) rows.push(row('pluginproblem', esc(problem)))
  say(rows)
}

function emitAgents() {
  const list = state.agents ?? []
  const rows = [`agents\t${list.length}`]
  for (const agent of list) {
    rows.push(row('agent', esc(agent.id), esc(agent.label), bit(agent.installed), esc(agent.install), bit(agent.adapter)))
  }
  say(rows)
}

function emitDefs() {
  const list = state.defs ?? []
  const rows = [`defs\t${list.length}`]
  for (const def of list) {
    rows.push(row('def', esc(def.slug), esc(def.name), esc(def.role), esc(def.provider), esc(def.instructions ?? ''), esc(def.state ?? 'active')))
  }
  say(rows)
}

function emitCredits() {
  const credits = state.credits
  if (!credits) {
    say([row('credits', '0', '0', '0', '0', '0', '', '', '')])
    return
  }
  say([row('credits', '1', num(credits.balance), num(credits.monthly ?? 0), bit(credits.enabled), esc(credits.buyUrl ?? ''), bit(credits.plan), esc(credits.planUrl ?? ''), esc(credits.machinesStopAt ?? ''))])
}

function emitChats() {
  const list = state.chats ?? []
  const rows = [`chats\t${list.length}`]
  for (const chat of list) {
    rows.push(row('chat', esc(chat.id), esc(chat.agent), esc(chat.slug ?? ''), esc(chat.title ?? ''), esc(chat.last ?? ''), num(chat.updatedAt), bit(chat.running), bit(chat.waiting), num(chat.queued ?? 0), esc(chat.parent ?? '')))
  }
  const active = list.find((one) => one.id === state.activeChat)
  if (active?.slug) rows.push(row('current', esc(active.slug)))
  say(rows)
}

function emitActive() {
  const active = state.chats.find((one) => one.id === state.activeChat)
  const slug = active?.slug ?? state.activeSlug ?? ''
  state.activeSlug = slug
  say([
    row('active', esc(state.activeAgent ?? ''), esc(slug), bit(state.hasItems)),
    row('current', esc(slug))
  ])
}

function emitFound() {
  const rows = [
    row('found', num(state.found.length), num(state.ignored.length), bit(state.asked))
  ]
  for (const each of state.found) {
    rows.push(row('frow', esc(each.ref), esc(each.app), esc(each.appLabel), esc(each.scope), esc(each.name), esc(each.description), esc(each.prompt), esc(each.model ?? ''), esc((each.tools ?? []).join(', '))))
  }
  for (const each of state.ignored) {
    rows.push(row('irow', esc(each.ref), esc(each.app), esc(each.appLabel), esc(each.scope), esc(each.name), esc(each.description), esc(each.prompt), esc(each.model ?? ''), esc((each.tools ?? []).join(', '))))
  }
  say(rows)
}

function emitTools(agent) {
  const tools = state.tools[agent]
  if (!tools) return
  const rows = [row('toolsreset', esc(agent))]
  for (const skill of tools.skills ?? []) rows.push(row('skill', esc(agent), esc(skill.name), esc(skill.where), esc(skill.load)))
  for (const mcp of tools.mcp ?? []) rows.push(row('mcp', esc(agent), esc(mcp.name), esc(mcp.source), esc(mcp.status)))
  say(rows)
}

function whenOf(at) {
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })
}

function emitMemory(view) {
  if (!view) return
  state.memories[view.slug] = view
  const rows = [
    row('mem', esc(view.slug), esc(view.notice ?? ''), esc(view.agent?.file ?? ''), esc(view.agent?.text ?? ''), esc(view.agent?.version ?? ''), esc(view.shared?.file ?? ''), esc(view.shared?.text ?? ''), esc(view.shared?.version ?? ''))
  ]
  for (const each of view.pending ?? []) rows.push(row('mempending', esc(each.id), esc(each.scope), esc(each.line), esc(each.taint)))
  for (const each of view.recent ?? []) rows.push(row('memrecent', esc(each.id), esc(whenOf(each.at)), esc(each.by), esc(each.status), esc(each.line)))
  say(rows)
}

function dateOf(at) {
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function emitSessions() {
  const list = Array.isArray(state.sessions) ? state.sessions : []
  const rows = [`sessions\t${list.length}`]
  for (const item of list) {
    rows.push(row('session', esc(item.source), esc(item.id), esc(item.title), esc(dateOf(item.at)), num(item.count), esc(item.agent), bit(item.resumable)))
  }
  say(rows)
}

function emitApps() {
  const view = state.apps
  if (!view) {
    say([row('apps', '0', 'signed-out', '0', '')])
    return
  }
  const rows = [row('apps', '1', esc(view.step ?? 'signed-out'), bit(view.canManage), esc(view.error ?? ''))]
  for (const app of view.toolkits ?? []) {
    rows.push(row('approw', esc(app.slug), esc(app.name), esc(app.description), esc(app.logo ?? ''), esc(app.category ?? ''), bit(app.recommended), bit(app.connected)))
  }
  say(rows)
}

function emitUnread(prefs) {
  const unread = prefs?.agentUnread
  if (!unread || typeof unread !== 'object') return
  const entries = Object.entries(unread).filter(([, count]) => Number.isInteger(count) && count > 0)
  const rows = [`unreads\t${entries.length}`]
  for (const [slug, count] of entries) rows.push(row('unread', esc(slug), num(count)))
  say(rows)
}

function sendInit() {
  if (!rawSend) return
  rawSend(JSON.stringify({ kind: 'ai-list' }))
  rawSend(JSON.stringify({ kind: 'agent-defs-list' }))
  rawSend(JSON.stringify({ kind: 'agents-found-list' }))
}

function startPoll() {
  if (pollTimer) return
  pollTimer = setInterval(() => {
    if (!state.connectorsOpen) { stopPoll(); return }
    sendMessage({ kind: 'apps-list', filter: state.lastFilter })
  }, POLL_MS)
}

function stopPoll() {
  if (!pollTimer) return
  clearInterval(pollTimer)
  pollTimer = 0
}

function sendMessage(message) {
  const text = typeof message === 'string' ? message : JSON.stringify(message)
  const fn = rawSend ?? globalThis.feegaSend
  if (typeof fn === 'function') fn(text)
}

function findDef(slug) {
  return state.defs.find((one) => one.slug === slug) ?? null
}

function mergeDef(message) {
  const existing = findDef(message.slug)
  const base = existing ? { ...existing } : { slug: message.slug }
  const name = String(message.name ?? base.name ?? '').trim()
  const role = String(message.role ?? base.role ?? '')
  const provider = String(message.provider ?? base.provider ?? 'claude')
  const instructions = String(message.instructions ?? base.instructions ?? '')
  const merged = { ...base, slug: message.slug, name: name || base.name || '', role, provider, instructions }
  if (existing) Object.assign(existing, merged)
  else state.defs.push(merged)
  return merged
}

function queueDefSave(slug, agent, immediate) {
  const flush = () => {
    clearTimeout(saveTimers.get(slug))
    saveTimers.delete(slug)
    const last = pendingSaves.get(slug)
    pendingSaves.delete(slug)
    if (last) sendMessage({ kind: 'agent-def-save', agent: last })
  }
  pendingSaves.set(slug, agent)
  if (immediate) { flush(); return }
  clearTimeout(saveTimers.get(slug))
  saveTimers.set(slug, setTimeout(flush, SAVE_DELAY_MS))
}

function flushAll() {
  for (const [slug, timer] of [...saveTimers]) {
    clearTimeout(timer)
    saveTimers.delete(slug)
    const last = pendingSaves.get(slug)
    pendingSaves.delete(slug)
    if (last) sendMessage({ kind: 'agent-def-save', agent: last })
  }
  for (const [key, timer] of [...memTimers]) {
    clearTimeout(timer)
    memTimers.delete(key)
    const last = pendingMem.get(key)
    pendingMem.delete(key)
    if (last) sendMessage(last)
  }
}

function queueMemorySave(message) {
  const key = `${message.slug}:${message.scope}`
  pendingMem.set(key, message)
  clearTimeout(memTimers.get(key))
  memTimers.set(key, setTimeout(() => {
    memTimers.delete(key)
    const last = pendingMem.get(key)
    pendingMem.delete(key)
    if (last) sendMessage(last)
  }, MEM_DELAY_MS))
}

function currentSlug() {
  if (state.activeSlug) return state.activeSlug
  return state.defs[0]?.slug ?? ''
}

function importFile(picked) {
  if (typeof document === 'undefined') return
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = FILE_ACCEPT
  input.style.position = 'fixed'
  input.style.left = '-1000px'
  input.style.top = '-1000px'
  document.body.append(input)
  input.addEventListener('change', () => {
    const file = input.files?.[0]
    input.remove()
    if (!file) return
    if (file.size > MAX_IMPORT_BYTES) {
      say([row('importrefusal', esc('That file is over 10 MB.'))])
      return
    }
    say([row('importrefusal', ''), row('importbusy')])
    file.text().then((text) => {
      const message = { kind: 'import-text', text, name: file.name, origin: 'file', picked: picked || null }
      sendMessage(message)
    }).catch(() => {
      say([row('importresult', esc('That file could not be read.'))])
    })
  })
  input.click()
}

function handleOutgoing(json) {
  let message
  try { message = JSON.parse(json) } catch { return false }
  if (!message || typeof message !== 'object') return false
  const kind = message.kind
  if (kind === 'agents-open-memory') {
    const slug = currentSlug()
    if (slug) sendMessage({ kind: 'memory-ask', slug })
    say([row('open', 'memory', esc(slug))])
    return true
  }
  if (kind === 'agents-open-plugins') {
    say([row('open', 'plugins')])
    return true
  }
  if (kind === 'agents-open-connectors') {
    state.connectorsOpen = true
    const filter = { search: '', category: state.lastFilter.category || 'all' }
    state.lastFilter = filter
    sendMessage({ kind: 'apps-list', filter })
    say([row('open', 'connectors')])
    return true
  }
  if (kind === 'agents-open-provider') {
    state.providerOpen = true
    say([row('open', 'provider')])
    return true
  }
  if (kind === 'agents-open-import') {
    state.importOpen = true
    state.sessions = null
    sendMessage({ kind: 'import-list' })
    say([row('open', 'import')])
    return true
  }
  if (kind === 'agents-open-settings') {
    sendMessage({ kind: 'agent-tools-ask', agent: message.provider })
    sendMessage({ kind: 'memory-ask', slug: message.slug })
    return true
  }
  if (kind === 'agents-new') {
    const agent = { slug: message.slug, name: message.name, role: message.role, provider: message.provider, instructions: message.instructions }
    state.defs.push({ ...agent, state: 'active' })
    sendMessage({ kind: 'agent-def-save', agent })
    sendMessage({ kind: 'agent-tools-ask', agent: message.provider })
    sendMessage({ kind: 'memory-ask', slug: message.slug })
    return true
  }
  if (kind === 'agents-save') {
    const agent = mergeDef(message)
    queueDefSave(agent.slug, agent, Boolean(message.now))
    if (message.tools) sendMessage({ kind: 'agent-tools-ask', agent: agent.provider })
    return true
  }
  if (kind === 'agents-flush') {
    flushAll()
    return true
  }
  if (kind === 'agents-panel') {
    if (message.panel === 'connectors' && message.open === false) { state.connectorsOpen = false; stopPoll() }
    if (message.panel === 'provider' && message.open === false) state.providerOpen = false
    if (message.panel === 'import' && message.open === false) state.importOpen = false
    return true
  }
  if (kind === 'agents-import-file') {
    importFile(message.picked ?? '')
    return true
  }
  if (kind === 'agents-plugin-handle') return true
  if (kind === 'memory-save') {
    queueMemorySave(message)
    return true
  }
  if (kind === 'apps-list') {
    state.lastFilter = { search: String(message.filter?.search ?? ''), category: String(message.filter?.category ?? 'all') }
    return false
  }
  if (kind === 'apps-connect' || (kind === 'sign-in' && state.connectorsOpen)) {
    if (state.connectorsOpen) startPoll()
    return false
  }
  if (kind === 'ai-start' || kind === 'ai-switch') {
    state.providerOpen = false
    return false
  }
  return false
}

function hear(message) {
  if (!message || typeof message !== 'object') return
  const kind = message.kind
  if (kind === 'ai-agents') {
    state.agents = Array.isArray(message.agents) ? message.agents : []
    emitAgents()
    return
  }
  if (kind === 'ai-credits') {
    state.credits = message.credits ?? null
    emitCredits()
    return
  }
  if (kind === 'agent-defs') {
    state.defs = Array.isArray(message.agents) ? message.agents : []
    emitDefs()
    return
  }
  if (kind === 'ai-chats') {
    state.chats = Array.isArray(message.chats) ? message.chats : []
    if (message.active) state.activeChat = message.active
    const active = state.chats.find((one) => one.id === state.activeChat)
    if (active?.slug) state.activeSlug = active.slug
    emitChats()
    emitActive()
    return
  }
  if (kind === 'ai-chat') {
    if (message.chat) state.activeChat = message.chat
    if (message.agent) state.activeAgent = message.agent
    state.hasItems = Array.isArray(message.items) && message.items.length > 0
    const active = state.chats.find((one) => one.id === state.activeChat)
    if (active?.slug) state.activeSlug = active.slug
    emitActive()
    return
  }
  if (kind === 'ai-state') {
    if (message.agent) state.activeAgent = message.agent
    if (message.chat) state.activeChat = message.chat
    const active = state.chats.find((one) => one.id === state.activeChat)
    if (active?.slug) state.activeSlug = active.slug
    emitActive()
    return
  }
  if (kind === 'agents-found') {
    state.found = Array.isArray(message.found) ? message.found : []
    state.ignored = Array.isArray(message.ignored) ? message.ignored : []
    state.asked = Boolean(message.asked)
    emitFound()
    return
  }
  if (kind === 'agent-tools') {
    const tools = message.tools
    if (!tools?.agent) return
    state.tools[tools.agent] = tools
    emitTools(tools.agent)
    return
  }
  if (kind === 'memory') {
    emitMemory(message.memory)
    return
  }
  if (kind === 'import-sessions') {
    state.sessions = Array.isArray(message.rows) ? message.rows : []
    emitSessions()
    return
  }
  if (kind === 'import-result') {
    const error = message.error ?? null
    say([row('importresult', error ? esc(error) : '')])
    return
  }
  if (kind === 'plugins') {
    state.plugins = message.catalog ?? null
    state.pluginInstall = Boolean(message.canInstall)
    emitPlugins()
    return
  }
  if (kind === 'connected-apps') {
    state.apps = message.view ?? null
    emitApps()
    return
  }
  if (kind === 'app') {
    emitUnread(message.prefs)
    return
  }
  if (kind === 'settings') {
    const level = message.values?.['feegaInspect.chatDetail']
    if (level === 'conversation' || level === 'steps' || level === 'full') say([row('detail', esc(level))])
    return
  }
  if (kind === 'show-chat') {
    if (message.chat) state.activeChat = message.chat
    return
  }
}

function wrap() {
  if (wrapped || typeof globalThis.feegaSend !== 'function') return
  rawSend = globalThis.feegaSend
  const previous = rawSend
  const next = (json) => {
    if (handleOutgoing(json)) return
    previous(json)
  }
  next.__bloodAgents = true
  globalThis.feegaSend = next
  wrapped = true
}

function init() {
  if (initialized) return
  initialized = true
  emitPlugins()
  sendInit()
  say([row('link', bit(Boolean(globalThis.feegaEngine?.linked)))])
}

function boot() {
  if (!globalThis.feegaSend || !globalThis.feegaSay || !globalThis.blood) { setTimeout(boot, 30); return }
  wrap()
  init()
}

setTimeout(boot, 30)

addEventListener('feega-message', (event) => {
  let message = event.detail
  if (typeof message === 'string') {
    try { message = JSON.parse(message) } catch { return }
  }
  hear(message)
})

addEventListener('feega-engine', () => {
  wrap()
  const up = Boolean(globalThis.feegaEngine?.linked)
  if (up !== linked) {
    linked = up
    if (!up) {
      stopPoll()
      state.connectorsOpen = false
      state.providerOpen = false
    }
    say([row('link', bit(up))])
    if (up) {
      initialized = false
      init()
    }
  }
})

addEventListener('contextmenu', (event) => {
  if (event.clientX > 52) return
  if (state.connectorsOpen || state.providerOpen || state.importOpen) return
  const active = state.defs.filter((one) => (one.state ?? 'active') === 'active')
  const top = 134
  const step = 38
  const at = Math.floor((event.clientY - top) / step)
  if (event.clientY < top || at >= active.length) return
  const def = active[at]
  if (!def?.slug) return
  event.preventDefault()
  say([row('ctx', esc(def.slug), esc(event.clientX), esc(event.clientY))])
})

addEventListener('focus', () => {
  if (state.providerOpen) sendMessage({ kind: 'ai-list' })
})
