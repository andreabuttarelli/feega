export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const bit = (v) => (v ? '1' : '0')
const num = (n) => (Number.isFinite(Number(n)) ? String(Number(n)) : '0')
const say = (rows) => { if (rows.length && globalThis.feegaSay) globalThis.feegaSay('elements', rows) }

const PEER_COLOURS = ['#e5484d', '#f76b15', '#d6a100', '#30a46c', '#0091ff', '#ff5100', '#1f5fff', '#00a2c7']
const HASH_BASE = 31
const MAX_AVATARS = 2
const HOST_PEER = 'host'
const DEFAULT_BREAKPOINTS = { direction: 'mobile-first', points: [{ name: 'sm', px: 640 }, { name: 'md', px: 768 }, { name: 'lg', px: 1024 }, { name: 'xl', px: 1280 }, { name: '2xl', px: 1536 }] }
const MB = 1024 * 1024
const MAX_IMAGE_BYTES = 5 * MB
const MAX_FILE_BYTES = 20 * MB
const LIMITS = { files: 10, images: 5 }
const IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif']
const TEXT_EXT = ['txt', 'md', 'mdx', 'json', 'csv', 'tsv', 'yaml', 'yml', 'toml', 'xml', 'log', 'ini', 'env', 'rst']
const CODE_EXT = ['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'svelte', 'vue', 'astro', 'html', 'css', 'scss', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'h', 'cpp', 'cs', 'php', 'sh', 'sql', 'graphql']
const IMAGE_ACCEPT = [...IMAGE_MIMES].join(',')
const ANY_ACCEPT = 'image/*,.pdf,.txt,.md,.mdx,.json,.csv,.tsv,.yaml,.yml,.toml,.xml,.log,.ini,.env,.rst,.ts,.tsx,.js,.jsx,.mjs,.cjs,.svelte,.vue,.astro,.html,.css,.scss,.py,.rb,.go,.rs,.java,.kt,.swift,.c,.h,.cpp,.cs,.php,.sh,.sql,.graphql'

const POLICY_ROWS = [
  { id: 'ask', name: 'Ask every time', hint: 'Every tool call waits for your answer.', danger: false },
  { id: 'edits', name: 'Allow edits, ask for commands', hint: 'File edits and reads go through; commands and fetches ask.', danger: false },
  { id: 'auto', name: 'Auto', hint: 'No prompts in normal work. Hard blocks, your rules and untrusted content still stop or ask.', danger: false }
]
const CHAT_FIELDS = ['chat', 'slug', 'title', 'status', 'branch']
const DEFAULT_BREAKPOINT_MAP = DEFAULT_BREAKPOINTS.points

let rawSend = null
let wrapped = false
const send = (message) => {
  const fn = rawSend ?? globalThis.feegaSend
  if (typeof fn === 'function') fn(JSON.stringify(message))
}

let lastChatEmit = ''

const state = {
  linked: false,
  inited: false,
  route: '',
  url: '',
  breakpoints: DEFAULT_BREAKPOINTS,
  theme: '',
  viewOnly: false,
  meEmail: '',
  peers: [],
  swipesCount: 0,
  swipesDot: false,
  swipesOpen: false,
  knownSwipes: new Set(),
  run: null,
  runs: [],
  chatId: null,
  imagesAllowed: true,
  context: null,
  dropped: false,
  contextRow: { name: '', place: '', title: '' },
  pics: [],
  files: [],
  refusals: [],
  plusOpen: false,
  plusSheet: 'root',
  notice: '',
  meterOpen: false,
  stopConfirm: false,
  zoom: -1,
  prompt: '',
  side: 'left',
  windows: { list: [], order: [], width: 420, preview: true },
  settingsSlug: '',
  branches: {},
  chats: [],
  defs: [],
  treePreview: new Map(),
  pictureData: new Map(),
  missingPictures: new Set(),
  chatItems: [],
  askedPictures: new Set(),
  fileInput: null,
  dragDepth: 0
}

function colourOf(userId) {
  const hash = [...String(userId ?? '')].reduce((sum, char) => (sum * HASH_BASE + char.charCodeAt(0)) >>> 0, 0)
  return PEER_COLOURS[hash % PEER_COLOURS.length]
}
function colourInt(hex) {
  const value = parseInt(String(hex).replace('#', ''), 16)
  return Number.isFinite(value) ? value : 0x1f5eff
}
function initialsOf(name) {
  return String(name ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join('') || '?'
}
function selfAvatar(email) {
  const local = email ? email.split('@')[0].split(/[._-]+/).join(' ') : ''
  return { initials: email ? initialsOf(local) : 'Y', colour: colourOf(email ?? 'self') }
}

function emit() {
  const rows = []
  const me = selfAvatar(state.meEmail)
  const peers = [...new Map((state.peers ?? []).filter((peer) => peer && peer.userId !== HOST_PEER).map((peer) => [peer.userId, peer])).values()]
  rows.push(['presence', bit(state.viewOnly), clean(me.initials), num(colourInt(me.colour)), num(peers.length)].join('\t'))
  for (const peer of peers.slice(0, MAX_AVATARS)) {
    rows.push(['peer', clean(initialsOf(peer.name)), num(colourInt(colourOf(peer.userId))), clean(peer.name), bit(Boolean(peer.selection || peer.view))].join('\t'))
  }
  rows.push(['swipes', num(state.swipesCount), bit(state.swipesDot)].join('\t'))
  if (state.run) rows.push(['run', '1', clean(state.run.id), clean(state.run.branch ?? ''), clean(state.run.status === 'working' ? 'working' : 'idle')].join('\t'))
  else rows.push(['run', '0', '', '', 'none'].join('\t'))
  const view = contextView()
  rows.push(['context', bit(Boolean(state.context)), bit(state.dropped), clean(view.name), clean(view.place), clean(view.title)].join('\t'))
  rows.push(['picsreset'].join('\t'))
  for (const pic of state.pics) rows.push(['pic', clean(pic.name), clean(pic.mimeType)].join('\t'))
  rows.push(['filesreset'].join('\t'))
  for (const file of state.files) rows.push(['file', clean(file.name), clean(file.path ?? '')].join('\t'))
  rows.push(['refusalsreset'].join('\t'))
  for (const refusal of state.refusals) rows.push(['refusal', clean(refusal)].join('\t'))
  rows.push(['imagesallowed', bit(state.imagesAllowed)].join('\t'))
  const notice = state.notice
  state.notice = ''
  rows.push(['notice', clean(notice)].join('\t'))
  rows.push(['sentreset'].join('\t'))
  state.chatItems.forEach((item, at) => {
    if (item?.kind !== 'user') return
    ;(item.images ?? []).forEach((image, idx) => {
      const status = state.pictureData.has(image.hash) ? 'ready' : state.missingPictures.has(image.hash) ? 'missing' : 'loading'
      rows.push(['sent', num(at), num(idx), status].join('\t'))
    })
  })
  rows.push(['winsreset'].join('\t'))
  const expanded = expandedSlug()
  rows.push(['wins', clean(expanded ?? ''), bit(state.windows.preview), clean(previewUrl()), clean(frontSlug() ?? ''), num(state.windows.width), clean(state.settingsSlug), clean(state.side)].join('\t'))
  const area = areaRect()
  state.windows.list.forEach((one, at) => {
    const rect = frameOf(one, area)
    if (!rect) return
    rows.push(['win', clean(one.slug), clean(one.state), num(rect.x), num(rect.y), num(rect.w), num(rect.h), num(state.windows.order.indexOf(one.slug)), bit(frontSlug() === one.slug), clean(WINDOW_STATES[one.state].side), clean(one.dockWidth)].join('\t'))
  })
  const sig = rows.join('\n')
  if (sig === lastChatEmit) return
  lastChatEmit = sig
  say(rows)
}

function previewUrl() {
  if (!state.url) return ''
  try { return new URL(state.route || '/', state.url).href } catch { return '' }
}

function activeChat() {
  return state.chats.find((chat) => chat.id === state.chatId) ?? null
}

function emitContext() {
  if (!state.context) {
    state.contextRow = { name: '', place: '', title: '' }
    return
  }
  const context = state.context
  const proposal = /^Proposal: (.+)$/m.exec(context)
  if (proposal) { state.contextRow = { name: 'Proposal', place: proposal[1], title: proposal[1] }; return }
  const board = /^Board: (.+) \(.+\)$/m.exec(context)
  if (board) { state.contextRow = { name: 'Board', place: board[1], title: board[1] }; return }
  const many = /^Feega selection: (\d+ elements)/.exec(context)
  if (many) { state.contextRow = { name: many[1], place: '', title: many[1] }; return }
  const source = /^source: (.+?):(\d+):\d+$/m.exec(context)
  const selector = /^selector: (.+)$/m.exec(context)
  if (source) {
    const tag = selector ? selector[1].split('.')[0] : ''
    const names = { h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', h4: 'Heading 4', h5: 'Heading 5', h6: 'Heading 6', p: 'Paragraph', span: 'Text', button: 'Button', a: 'Link', img: 'Image', svg: 'Icon', ul: 'List', ol: 'List', li: 'List item', nav: 'Navigation' }
    const place = `${source[1].split('/').pop()}:${source[2]}`
    state.contextRow = { name: names[tag] ?? 'Element', place, title: selector ? `${source[1]}:${source[2]} ${selector[1]}` : place }
    return
  }
  const focused = /^focused component: (.+?) \((.+?):(\d+):\d+\)$/m.exec(context)
  if (focused) { state.contextRow = { name: focused[1], place: `${focused[2].split('/').pop()}:${focused[3]}`, title: `${focused[2]}:${focused[3]}` }; return }
  const route = /^page: (.+)$/m.exec(context)
  if (route) { state.contextRow = { name: 'Page', place: route[1], title: route[1] }; return }
  state.contextRow = { name: 'Element', place: '', title: '' }
}

function contextView() {
  if (!state.context || state.dropped) return { name: '', place: '', title: '' }
  return state.contextRow
}

function escapeSelector(name) {
  return String(name).replace(/[^\w-]/g, '\\$&')
}

function selectorOfPick(pick) {
  return [pick.tag, ...String(pick.classes ?? '').split(/\s+/).filter(Boolean).map(escapeSelector)].join('.')
}

function textLine(pick) {
  const text = String(pick.rendered ?? '').replace(/\s+/g, ' ').trim()
  if (!text) return null
  return `text: "${text.length > 120 ? `${text.slice(0, 120).trimEnd()}…` : text}"`
}

function measuredLine(pick) {
  const props = ['font-size', 'font-weight', 'line-height'].filter((prop) => pick.styles?.[prop]).map((prop) => `${prop} ${pick.styles[prop]}`)
  if (!props.length) return null
  const rect = pick.rect ?? {}
  return `measured on screen: ${[...props, `box ${Math.round(rect.width ?? 0)}x${Math.round(rect.height ?? 0)}px`].join(', ')}`
}

function breakpointOf(width) {
  const set = state.breakpoints ?? DEFAULT_BREAKPOINTS
  const point = set.points.find((p) => p.px <= width) ?? null
  if (!point) return ''
  const op = set.direction === 'desktop-first' ? '≤' : '≥'
  return `${point.name} ${op} ${point.px}px`
}

function contextOfPick(pick) {
  const view = { width: pick.viewport ?? pick.parentWidth ?? 0, route: state.route, breakpoint: breakpointOf(pick.viewport ?? pick.parentWidth ?? 0), theme: state.theme && state.theme !== 'default' ? state.theme : '' }
  const lines = ['Feega selection']
  const place = `${pick.source.file}:${pick.source.line}:${pick.source.col}`
  lines.push(`source: ${place}`)
  lines.push(`selector: ${selectorOfPick(pick)}`)
  const text = textLine(pick)
  if (text) lines.push(text)
  const measured = measuredLine(pick)
  if (measured) lines.push(measured)
  if (pick.component) lines.push(`component: ${pick.component.file}:${pick.component.line}:${pick.component.col}`)
  if ((pick.instances ?? 1) > 1) lines.push(`instance: ${(pick.instanceIndex ?? 0) + 1} of ${pick.instances}`)
  lines.push(`page: ${view.route || '/'}`)
  lines.push(`preview: ${view.width}px`)
  if (view.breakpoint) lines.push(`breakpoint: ${view.breakpoint}`)
  if (view.theme) lines.push(`theme: ${view.theme}`)
  lines.push('scope: this element only, unless the message speaks of several')
  const first = String(pick.classes ?? '').split(/\s+/).find(Boolean)
  if (first && (pick.classCount ?? 0) > 1) lines.push(`shared class: ${first} is on ${pick.classCount} elements of this page. Its rule changes them all: change it when the message speaks of several, such as these cards, and give this element a rule of its own when it speaks of one`)
  const path = [...(pick.ancestors ?? []).map((a) => a.name), pick.name].join(' › ')
  lines.push(`path: ${path}`)
  const entries = Object.entries(pick.styles ?? {}).slice(0, 24)
  if (entries.length) {
    lines.push('styles:')
    for (const [prop, value] of entries) lines.push(`  ${prop}: ${value}`)
  }
  return lines.join('\n')
}

function kindOf(name, mimeType) {
  const ext = String(name ?? '').includes('.') ? String(name).split('.').pop().toLowerCase() : ''
  if (IMAGE_EXT.includes(ext)) return 'image'
  if (ext === 'pdf') return 'pdf'
  if (TEXT_EXT.includes(ext)) return 'text'
  if (CODE_EXT.includes(ext)) return 'code'
  if (IMAGE_MIMES.has(mimeType)) return 'image'
  if (String(mimeType).startsWith('text/')) return 'text'
  return 'other'
}

function admissionRow(kind) {
  if (kind === 'reference') return { label: 'Files', maxBytes: null }
  if (kind === 'image') return { label: 'Images', maxBytes: MAX_IMAGE_BYTES }
  if (kind === 'pdf') return { label: 'PDFs', maxBytes: MAX_FILE_BYTES }
  if (kind === 'text') return { label: 'Text files', maxBytes: MAX_FILE_BYTES }
  if (kind === 'code') return { label: 'Code files', maxBytes: MAX_FILE_BYTES }
  return { label: 'Files', maxBytes: MAX_FILE_BYTES }
}

function admit(held, incoming, takesImages) {
  const accepted = []
  const refusals = []
  let images = held.images
  let total = held.total
  for (const candidate of incoming) {
    const kind = candidate.path ? 'reference' : kindOf(candidate.name, candidate.mimeType)
    const limit = admissionRow(kind)
    const image = kind === 'image'
    if (image && !takesImages) { refusals.push(`"${candidate.name}" left out: this agent can't read images.`); continue }
    if (limit.maxBytes !== null && candidate.size > limit.maxBytes) {
      refusals.push(`"${candidate.name}" is ${(candidate.size / MB).toFixed(1)} MB. ${limit.label} can be up to ${limit.maxBytes / MB} MB.`)
      continue
    }
    if (image && images >= LIMITS.images) { refusals.push(`"${candidate.name}" left out: a message takes up to ${LIMITS.images} images.`); continue }
    if (total >= LIMITS.files) { refusals.push(`"${candidate.name}" left out: a message takes up to ${LIMITS.files} attachments.`); continue }
    accepted.push(candidate)
    total++
    images += image ? 1 : 0
  }
  return { accepted, refusals }
}

function mimeOfName(name) {
  const ext = String(name ?? '').split('.').pop()?.toLowerCase() ?? ''
  const map = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' }
  return map[ext] ?? ''
}

function readAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

async function attachFiles(fileList) {
  const incoming = [...fileList].map((file) => ({ name: file.name, mimeType: file.type || mimeOfName(file.name), size: file.size, file }))
  const { accepted, refusals } = admit({ images: state.pics.length, total: state.pics.length + state.files.length }, incoming, state.imagesAllowed)
  const failed = []
  for (const item of accepted) {
    const data = await readAsBase64(item.file).catch(() => null)
    if (data === null) { failed.push(`"${item.name}" couldn't be read. If it is a folder, drag it from the Explorer.`); continue }
    if (kindOf(item.name, item.mimeType) === 'image') state.pics = [...state.pics, { name: item.name, mimeType: item.mimeType || mimeOfName(item.name), data, size: item.size }]
    else state.files = [...state.files, { name: item.name, mimeType: item.mimeType || mimeOfName(item.name), data, size: item.size }]
  }
  state.refusals = [...refusals, ...failed]
  emit()
}

function ensureFileInput() {
  if (state.fileInput) return state.fileInput
  const input = document.createElement('input')
  input.type = 'file'
  input.multiple = true
  input.style.display = 'none'
  input.addEventListener('change', () => {
    const files = [...(input.files ?? [])]
    input.value = ''
    if (files.length) void attachFiles(files)
  })
  document.body.append(input)
  state.fileInput = input
  return input
}

function pickFiles(imagesOnly) {
  const input = ensureFileInput()
  input.accept = imagesOnly ? IMAGE_ACCEPT : ANY_ACCEPT
  input.click()
}

function contextRow() {
  return state.contextRow
}

function hearPresence(message) {
  if (message.kind === 'account') {
    state.viewOnly = message.visitor?.role === 'viewer'
    state.meEmail = message.email ?? ''
    state.peers = state.peers.filter((peer) => peer.userId !== HOST_PEER)
    emit()
    return true
  }
  if (message.kind === 'peers') {
    state.peers = Array.isArray(message.peers) ? message.peers : []
    emit()
    return true
  }
  return false
}

function hearSwipes(message) {
  if (message.kind !== 'swipes') return false
  const cards = Array.isArray(message.cards) ? message.cards : []
  const fresh = cards.filter((card) => !state.knownSwipes.has(card.id))
  const had = state.knownSwipes.size
  cards.forEach((card) => state.knownSwipes.add(card.id))
  if (fresh.length && had > fresh.length && !state.swipesOpen) state.swipesDot = true
  state.swipesCount = cards.length
  emit()
  return true
}

function pickRun() {
  const chat = state.chatId
  const runs = state.runs
  state.run = chat ? (runs.find((run) => run.chat === chat) ?? null) : (runs[0] ?? null)
}

function hearRuns(message) {
  if (message.kind === 'agent-runs') {
    state.runs = Array.isArray(message.runs) ? message.runs : []
    pickRun()
    emit()
    return true
  }
  return false
}

function hearChat(message) {
  if (message.kind === 'ai-chat') {
    if (message.chat !== undefined) state.chatId = message.chat
    if (typeof message.images === 'boolean') state.imagesAllowed = message.images
    if (Array.isArray(message.items)) { state.chatItems = message.items; collectPictures(message.items) }
    emit()
    return true
  }
  if (message.kind === 'ai-state') {
    if (typeof message.images === 'boolean') state.imagesAllowed = message.images
    if (message.chat) state.chatId = message.chat
    emit()
    return true
  }
  if (message.kind === 'ai-chats') {
    state.chats = Array.isArray(message.chats) ? message.chats : []
    state.chatId = message.active ?? state.chatId
    emit()
    return true
  }
  if (message.kind === 'agent-defs') {
    state.defs = Array.isArray(message.agents) ? message.agents : []
    emit()
    return true
  }
  if (message.kind === 'ai-image-data') {
    if (message.hash && message.data) state.pictureData.set(message.hash, { mimeType: message.mimeType ?? 'image/png', data: message.data })
    emit()
    return true
  }
  if (message.kind === 'ai-image-missing') {
    if (message.hash) state.missingPictures.add(message.hash)
    emit()
    return true
  }
  if (message.kind === 'ai-image-picked') {
    if (message.name && message.data) {
      const mimeType = mimeOfName(message.name) || 'image/png'
      state.pics = [...state.pics, { name: message.name, mimeType, data: message.data, size: Math.floor(message.data.replace(/=+$/, '').length * 0.75) }]
      emit()
    }
    return true
  }
  if (message.kind === 'show-chat') {
    state.chatId = message.chat ?? state.chatId
    return true
  }
  return false
}

function collectPictures(items) {
  const wanted = []
  const collect = (images) => {
    for (const image of images ?? []) {
      if (!image || typeof image.hash !== 'string') continue
      if (!state.pictureData.has(image.hash) && !state.askedPictures.has(image.hash)) wanted.push(image)
    }
  }
  for (const item of items ?? []) {
    if (item?.kind === 'user') collect(item.images)
    if (item?.kind === 'tool') collect(item.tool?.images)
  }
  for (const image of wanted) {
    state.askedPictures.add(image.hash)
    send({ kind: 'ai-image-get', image })
  }
}

const WINDOW_STATES = {
  floating: { frame: 'free', side: 'none' },
  'docked-left': { frame: 'dock', side: 'left' },
  'docked-right': { frame: 'dock', side: 'right' },
  minimised: { frame: 'hidden', side: 'none' },
  expanded: { frame: 'screen', side: 'none' }
}
const DOCK_STATE = { left: 'docked-left', right: 'docked-right' }
const MIN_WINDOW = { w: 320, h: 360 }
const DEFAULT_WINDOW = { w: 400, h: 560 }
const SNAP_ZONE_PX = 8
const CASCADE_MARGIN_PX = 16
const CASCADE_STEP_PX = 32
const CASCADE_STEPS = 6
const DOCK_PX = 420
const MIN_CANVAS_PX = 360

function areaRect() {
  return { x: 52, y: 8, w: Math.max(0, (window.innerWidth || 1024) - 52), h: Math.max(0, (window.innerHeight || 720) - 16) }
}

function within(value, low, high) { return Math.min(Math.max(value, low), Math.max(low, high)) }

function clampRect(rect, area, min = MIN_WINDOW) {
  const w = Math.min(Math.max(rect.w, min.w), area.w)
  const h = Math.min(Math.max(rect.h, min.h), area.h)
  return { x: within(rect.x, area.x, area.x + area.w - w), y: within(rect.y, area.y, area.y + area.h - h), w, h }
}

function moveBy(rect, dx, dy, area) { return clampRect({ ...rect, x: rect.x + dx, y: rect.y + dy }, area) }

function resizeRect(rect, edge, dx, dy, area, min = MIN_WINDOW) {
  const right = rect.x + rect.w
  const bottom = rect.y + rect.h
  const west = edge.includes('w')
  const north = edge.includes('n')
  const east = edge.includes('e')
  const south = edge.includes('s')
  const x = west ? within(rect.x + dx, area.x, right - min.w) : rect.x
  const y = north ? within(rect.y + dy, area.y, bottom - min.h) : rect.y
  const farX = east ? within(right + dx, rect.x + min.w, area.x + area.w) : right
  const farY = south ? within(bottom + dy, rect.y + min.h, area.y + area.h) : bottom
  return { x, y, w: farX - x, h: farY - y }
}

function dockedRect(side, area, width) { return { x: side === 'left' ? area.x : area.x + area.w - width, y: area.y, w: width, h: area.h } }

function clampDock(width, other, area, min = MIN_WINDOW) { return within(width, min.w, area.w - MIN_CANVAS_PX - other) }

function windowSize(area) { return { w: DEFAULT_WINDOW.w, h: Math.min(DEFAULT_WINDOW.h, Math.round(area.h * 0.7)) } }

function cascade(index, area, size = windowSize(area)) {
  const offset = (index % CASCADE_STEPS) * CASCADE_STEP_PX
  const rect = { x: area.x + area.w - size.w - CASCADE_MARGIN_PX - offset, y: area.y + CASCADE_MARGIN_PX + offset, ...size }
  return clampRect(rect, area)
}

function rowOf(one) { return WINDOW_STATES[one?.state] ?? WINDOW_STATES.floating }
function findWin(windows, slug) { return windows.list.find((one) => one.slug === slug) }
function raise(order, id) { return [...order.filter((one) => one !== id), id] }
function allowed(one, action) {
  if (!one) return false
  const row = rowOf(one)
  if (one.state === 'minimised') return action === 'restore' || action === 'close'
  if (one.state === 'expanded') return action === 'collapse' || action === 'close'
  return ['move', 'resize', 'dock', 'minimise', 'expand', 'close'].includes(action)
}
function updateWin(windows, slug, next) { return { ...windows, list: windows.list.map((one) => (one.slug === slug ? next(one) : one)) } }
function raised(windows, slug) { return { ...windows, order: raise(windows.order, slug) } }
function insetOf(windows, side, except) {
  return windows.list.filter((one) => one.slug !== except && rowOf(one).side === side).reduce((sum, one) => sum + one.dockWidth, 0)
}
function expandedSlug() { return state.windows.list.find((one) => one.state === 'expanded')?.slug ?? null }
function frontSlug() { return state.windows.order.findLast((slug) => rowOf(findWin(state.windows, slug)).frame !== 'hidden') ?? null }
function frameOf(one, area) {
  const row = rowOf(one)
  if (row.frame === 'free') return one.rect
  if (row.frame === 'dock' && row.side !== 'none') return dockedRect(row.side, area, one.dockWidth)
  return row.frame === 'screen' ? area : null
}
function collapsed(windows) {
  const open = expandedSlug()
  return open === null ? windows : updateWin(windows, open, (one) => ({ ...one, state: one.back }))
}
function relieved(windows, stateName, except) {
  return { ...windows, list: windows.list.map((one) => (one.state === stateName && one.slug !== except ? { ...one, back: stateName, state: 'minimised' } : one)) }
}
function isDock(stateName) { return WINDOW_STATES[stateName].frame === 'dock' }
function winOpen(windows, slug, area) {
  const known = findWin(windows, slug)
  if (known) return winFocus(allowed(known, 'restore') ? winRestore(windows, slug) : windows, slug)
  const rect = cascade(windows.list.length, area)
  const opening = expandedSlug()
  const stateName = opening === null ? DOCK_STATE.left : 'expanded'
  const made = { slug, state: stateName, back: DOCK_STATE.left, rect, dockWidth: windows.width }
  const base = opening === null ? relieved(windows, DOCK_STATE.left, slug) : collapsed(windows)
  return raised({ ...base, list: [...base.list, made] }, slug)
}
function winFocus(windows, slug) {
  const target = findWin(windows, slug)
  if (!target) return windows
  const open = expandedSlug()
  if (open === null || open === slug) return raised(windows, slug)
  return raised(winExpand(collapsed(windows), slug), slug)
}
function winMinimise(windows, slug) {
  if (!allowed(findWin(windows, slug), 'minimise')) return windows
  return updateWin(windows, slug, (one) => ({ ...one, back: one.state, state: 'minimised' }))
}
function winRestore(windows, slug) {
  if (!allowed(findWin(windows, slug), 'restore')) return windows
  const target = findWin(windows, slug).back
  const base = isDock(target) ? relieved(windows, target, slug) : windows
  const width = isDock(target) ? windows.width : findWin(windows, slug).dockWidth
  return raised(updateWin(base, slug, (one) => ({ ...one, state: one.back, dockWidth: width })), slug)
}
function winExpand(windows, slug) {
  if (!allowed(findWin(windows, slug), 'expand')) return windows
  return raised(updateWin(collapsed(windows), slug, (one) => ({ ...one, back: one.state, state: 'expanded' })), slug)
}
function winCollapse(windows, slug) {
  if (!allowed(findWin(windows, slug), 'collapse')) return windows
  const target = findWin(windows, slug).back
  const base = isDock(target) ? relieved(windows, target, slug) : windows
  return updateWin(base, slug, (one) => ({ ...one, state: one.back }))
}
function winClose(windows, slug) {
  return { ...windows, list: windows.list.filter((one) => one.slug !== slug), order: windows.order.filter((one) => one !== slug) }
}
function winDock(windows, slug, side, area) {
  if (!allowed(findWin(windows, slug), 'dock')) return windows
  const target = DOCK_STATE[side]
  const freed = relieved(windows, target, slug)
  const other = insetOf(freed, side === 'left' ? 'right' : 'left', slug)
  return raised(updateWin(freed, slug, (one) => ({ ...one, state: target, dockWidth: clampDock(windows.width, other, area) })), slug)
}
function winFloat(windows, slug, at, area) {
  const one = findWin(windows, slug)
  if (!allowed(one, 'move') || rowOf(one).frame !== 'dock') return windows
  const rect = clampRect({ x: at.x, y: at.y, w: one.dockWidth, h: one.rect.h }, area)
  return raised(updateWin(windows, slug, (each) => ({ ...each, state: 'floating', rect })), slug)
}
function winMove(windows, slug, dx, dy, area) {
  const one = findWin(windows, slug)
  if (!allowed(one, 'move') || rowOf(one).frame !== 'free') return windows
  return updateWin(windows, slug, (each) => ({ ...each, rect: moveBy(each.rect, dx, dy, area) }))
}
function winResize(windows, slug, edge, dx, dy, area) {
  const one = findWin(windows, slug)
  if (!allowed(one, 'resize')) return windows
  const row = rowOf(one)
  if (row.frame === 'free') return updateWin(windows, slug, (each) => ({ ...each, rect: resizeRect(each.rect, edge, dx, dy, area) }))
  const inner = row.side === 'left' ? 'e' : 'w'
  if (edge !== inner) return windows
  const other = insetOf(windows, row.side === 'left' ? 'right' : 'left')
  const fitted = clampDock(one.dockWidth + (row.side === 'left' ? dx : -dx), other, area)
  return { ...updateWin(windows, slug, (each) => ({ ...each, dockWidth: fitted })), width: fitted }
}
function winWidth(windows, slug, px, area) {
  const one = findWin(windows, slug)
  if (!allowed(one, 'resize') || rowOf(one).frame !== 'dock') return windows
  const other = insetOf(windows, rowOf(one).side === 'left' ? 'right' : 'left')
  const fitted = clampDock(px, other, area)
  return { ...updateWin(windows, slug, (each) => ({ ...each, dockWidth: fitted })), width: fitted }
}

const drag = { slug: '', kind: '', edge: '', origin: null, rect: null }

function winAct(message) {
  const area = areaRect()
  const slug = message.slug ?? ''
  const act = message.action
  if (act === 'open') state.windows = winOpen(state.windows, slug, area)
  else if (act === 'focus') state.windows = winFocus(state.windows, slug)
  else if (act === 'minimise') state.windows = winMinimise(state.windows, slug)
  else if (act === 'restore') state.windows = winRestore(state.windows, slug)
  else if (act === 'expand') state.windows = winExpand(state.windows, slug)
  else if (act === 'collapse') state.windows = winCollapse(state.windows, slug)
  else if (act === 'close') state.windows = winClose(state.windows, slug)
  else if (act === 'dock') state.windows = winDock(state.windows, slug, message.side ?? 'left', area)
  else if (act === 'float') state.windows = winFloat(state.windows, slug, { x: Number(message.x) || 0, y: Number(message.y) || 0 }, area)
  else if (act === 'width') state.windows = winWidth(state.windows, slug, Number(message.px) || DOCK_PX, area)
  else if (act === 'preview') state.windows = { ...state.windows, preview: Boolean(message.on) }
  else if (act === 'settings') {
    state.settingsSlug = message.open ? slug : state.settingsSlug === slug ? '' : state.settingsSlug
  } else if (act === 'drag-start') {
    const one = findWin(state.windows, slug)
    if (one) { drag.slug = slug; drag.kind = message.edge ? 'resize' : 'move'; drag.edge = message.edge ?? ''; drag.origin = { x: Number(message.x) || 0, y: Number(message.y) || 0 }; drag.rect = rowOf(one).frame === 'free' ? { ...one.rect } : frameOf(one, area) }
  } else if (act === 'drag-move' && drag.slug === slug && drag.origin) {
    const dx = (Number(message.x) || 0) - drag.origin.x
    const dy = (Number(message.y) || 0) - drag.origin.y
    const base = { ...state.windows, list: state.windows.list.map((one) => (one.slug === slug ? { ...one, rect: { ...drag.rect } } : one)) }
    if (drag.kind === 'move') state.windows = winMove(base, slug, dx, dy, area)
    else state.windows = winResize(base, slug, drag.edge, dx, dy, area)
  } else if (act === 'drag-end') {
    drag.slug = ''
    drag.origin = null
    drag.rect = null
  } else if (act === 'expand-chat') {
    state.windows = winExpand(state.windows, slug)
  } else if (act === 'close-expanded') {
    state.windows = winClose(state.windows, slug)
  }
  emit()
}

function intercept(next, json) {
  let message
  try { message = JSON.parse(json) } catch { return next(json) }
  if (!message || typeof message !== 'object') return next(json)
  if (message.kind === 'elements-ui') {
    const op = message.op
    if (op === 'pick-images') pickFiles(true)
    if (op === 'pick-files') pickFiles(false)
    if (op === 'pic-remove') { state.pics = state.pics.filter((_, i) => i !== Number(message.index)); emit() }
    if (op === 'file-remove') { state.files = state.files.filter((_, i) => i !== Number(message.index)); emit() }
    if (op === 'context-drop') { state.dropped = true; emit() }
    if (op === 'context-add') { state.dropped = false; emit() }
    if (op === 'swipes-open') { state.swipesOpen = Boolean(message.open); if (state.swipesOpen) state.swipesDot = false; emit() }
    if (op === 'notice') { state.notice = String(message.text ?? ''); emit() }
    if (op === 'win') winAct(message)
    if (op === 'context-clear') { state.context = null; state.dropped = false; emit() }
    if (op === 'side-flip') { state.side = state.side === 'left' ? 'right' : 'left'; emit() }
    if (op === 'artifact-board' || op === 'artifact-reveal' || op === 'board-action') return next(json)
    return
  }
  if (message.kind === 'ai-send') {
    if (state.context && !state.dropped && message.context == null) message.context = state.context
    if (state.pics.length) message.images = state.pics.map((pic) => ({ mimeType: pic.mimeType, data: pic.data }))
    if (state.files.length) message.files = state.files.map((file) => (file.path ? { name: file.name, path: file.path } : { name: file.name, data: file.data }))
    if (state.pics.length || state.files.length || state.context) {
      state.pics = []
      state.files = []
      state.refusals = []
      state.dropped = true
      emit()
    }
    return next(JSON.stringify(message))
  }
  if (message.kind === 'ai-policy' || message.kind === 'ai-mode' || message.kind === 'memory-ask' || message.kind === 'agent-run-enter' || message.kind === 'agent-run-reject' || message.kind === 'agent-def-remove' || message.kind === 'agent-def-save') {
    return next(json)
  }
  return next(json)
}

function installSend() {
  if (wrapped || !globalThis.feegaSend) return
  rawSend = globalThis.feegaSend
  wrapped = true
  globalThis.feegaSend = (json) => intercept(rawSend, json)
}

function init() {
  if (state.inited) return
  state.inited = true
  send({ kind: 'git-branches' })
}

function hear(message) {
  if (!message || typeof message !== 'object') return
  if (hearPresence(message)) return
  if (hearSwipes(message)) return
  if (hearRuns(message)) return
  if (hearChat(message)) return
  if (message.kind === 'app') {
    state.route = String(message.route ?? '')
    state.url = String(message.url ?? '')
    if (message.breakpoints && Array.isArray(message.breakpoints.points)) state.breakpoints = message.breakpoints
    state.theme = message.theme ?? ''
    emit()
    return
  }
  if (message.kind === 'trees') {
    const rows = message.view?.trees ?? []
    state.branches = Object.fromEntries(rows.flatMap((row) => (row.path === null ? [] : [[row.path, row.branch]])))
    return
  }
  if (message.kind === 'git-branches' || message.kind === 'git') {
    const branch = message.view?.branch
    if (typeof branch === 'string') state.branch = branch
    return
  }
  if (message.kind === 'ai-event') {
    const event = message.event
    if (event?.kind === 'text') {
      const last = state.treePreview.get('items') ?? []
      void last
    }
    if (event?.kind === 'tool') {
      const tool = event.tool
      collectPictures([{ kind: 'tool', tool }])
    }
    return
  }
}

addEventListener('feega-message', (event) => hear(event.detail))

addEventListener('feega-picked', (event) => {
  const pick = event.detail ?? null
  if (!pick?.source) return
  state.context = contextOfPick(pick)
  state.dropped = false
  emitContext()
  emit()
})

addEventListener('paste', (event) => {
  const files = [...(event.clipboardData?.files ?? [])]
  if (!files.length) return
  event.preventDefault()
  void attachFiles(files)
})

addEventListener('dragover', (event) => {
  const types = [...(event.dataTransfer?.types ?? [])]
  if (types.includes('Files')) event.preventDefault()
})

function nameOfPath(path) {
  return String(path ?? '').split(/[\\/]/).pop() || path
}

function pathsOfTransfer(transfer) {
  if (!transfer) return []
  const raw = [transfer.getData('text/uri-list') ?? '', transfer.getData('application/vnd.code.uri-list') ?? ''].join('\n')
  const out = []
  for (const line of raw.split(/\r?\n/)) {
    const text = line.trim()
    if (!text || text.startsWith('#') || !text.startsWith('file://')) continue
    try {
      const url = new URL(text)
      let path = decodeURIComponent(url.pathname)
      if (/^\/[A-Za-z]:/.test(path)) path = path.slice(1)
      if (path.length > 1) out.push(path.replace(/\/+$/, ''))
    } catch { continue }
  }
  return out
}

addEventListener('drop', (event) => {
  const transfer = event.dataTransfer
  const paths = pathsOfTransfer(transfer)
  if (paths.length) {
    event.preventDefault()
    for (const path of paths) {
      if (!state.files.some((one) => one.path === path) && state.files.length < LIMITS.files) state.files = [...state.files, { name: nameOfPath(path), path }]
    }
    emit()
    return
  }
  const files = [...(transfer?.files ?? [])]
  if (!files.length) return
  event.preventDefault()
  void attachFiles(files)
})

addEventListener('feega-engine', () => {
  installSend()
  const up = Boolean(globalThis.feegaEngine?.linked)
  if (up === state.linked) return
  state.linked = up
  state.inited = false
  if (!up) {
    state.peers = []
    state.swipesCount = 0
    state.run = null
    state.windows = { list: [], order: [], width: DOCK_PX, preview: true }
    state.chatId = null
    state.chatItems = []
    state.missingPictures.clear()
    state.context = null
    state.pics = []
    state.files = []
    state.refusals = []
    lastChatEmit = ''
    emit()
    return
  }
  lastChatEmit = ''
  init()
  emit()
})

setInterval(() => {
  installSend()
  if (globalThis.feegaCalm?.moving()) return
  emit()
}, 500)
setTimeout(() => {
  installSend()
  emit()
}, 60)
