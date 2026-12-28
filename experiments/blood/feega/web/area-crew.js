export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const keep = (s) => String(s ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\t/g, ' ').replace(/\n/g, '\\n').trim()
const flag = (b) => (b ? '1' : '0')
const num = (n) => (typeof n === 'number' && Number.isFinite(n) ? String(n) : '0')
const slugOf = (name) => String(name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
const say = (rows) => { globalThis.feegaSay?.('crew', rows) }
const send = (message) => { globalThis.feegaSend?.(JSON.stringify(message)) }

const AVATAR_FACES = ['wide', 'dot', 'wink', 'sleepy', 'squint', 'curious', 'smile', 'grin', 'happy', 'laugh', 'sad', 'visor', 'focus', 'surprise']
const AVATAR_COLORS = ['#f97316', '#2563eb', '#64748b', '#fdba74', '#1e40af', '#cbd5e1', '#c2410c', '#93c5fd', '#3f3f46']
const FNV_OFFSET = 2166136261
const FNV_PRIME = 16777619
const LOOK_COUNT = AVATAR_FACES.length * AVATAR_COLORS.length

function hashOf(seed) {
  let hash = FNV_OFFSET
  for (const char of String(seed ?? '')) hash = Math.imul(hash ^ char.charCodeAt(0), FNV_PRIME) >>> 0
  return hash
}

function homeLook(seed) {
  const slot = hashOf(seed) % LOOK_COUNT
  return { face: AVATAR_FACES[slot % AVATAR_FACES.length], color: AVATAR_COLORS[slot % AVATAR_COLORS.length] }
}

function assignLooks(seeds) {
  const taken = new Set()
  const faces = new Set()
  return seeds.map((seed) => {
    const wantsNewFace = faces.size < AVATAR_FACES.length
    let slot = hashOf(seed) % LOOK_COUNT
    while ((taken.has(slot) || (wantsNewFace && faces.has(AVATAR_FACES[slot % AVATAR_FACES.length]))) && taken.size < LOOK_COUNT) {
      slot = (slot + 1) % LOOK_COUNT
    }
    taken.add(slot)
    faces.add(AVATAR_FACES[slot % AVATAR_FACES.length])
    return { face: AVATAR_FACES[slot % AVATAR_FACES.length], color: AVATAR_COLORS[slot % AVATAR_COLORS.length] }
  })
}

const OUTCOME_TEXT = {
  proposed: 'Proposed a change',
  nothing: 'Nothing to change',
  failed: 'Failed',
  'over-runs': 'Stopped: daily run cap',
  'over-tokens': 'Stopped: daily token budget',
  'agent-off': 'Skipped: agent is off',
  asked: 'Asked you first'
}

const MINUTE_MS = 60000
const HOUR_S = 3600
const MINUTE_S = 60

function nextText(row, now) {
  if (!row.enabled) return 'Off'
  if (row.next === null || row.next === undefined) return 'No schedule'
  const minutes = Math.max(0, Math.round((row.next - now) / MINUTE_MS))
  return minutes < 60 ? `Next in ${minutes} min` : `Next ${new Date(row.next).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`
}

function ago(at, now) {
  const ms = now - Date.parse(at)
  if (!Number.isFinite(ms)) return ''
  const minutes = Math.max(0, Math.round(ms / MINUTE_MS))
  if (minutes < 1) return 'now'
  if (minutes < 60) return `${minutes}m`
  return minutes < 1440 ? `${Math.round(minutes / 60)}h` : `${Math.round(minutes / 1440)}d`
}

function runLine(run) {
  const parts = [
    OUTCOME_TEXT[run.outcome] ?? clean(run.outcome),
    run.tokens !== undefined && `${run.tokens} tokens`,
    (run.proposals ?? []).length > 0 && `${run.proposals.length} proposal`,
    run.note
  ]
  return parts.filter(Boolean).join(' · ')
}

function elapsedText(ms) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const two = (n) => String(n).padStart(2, '0')
  if (total >= HOUR_S) return `${Math.floor(total / HOUR_S)}h ${two(Math.floor((total % HOUR_S) / MINUTE_S))}m`
  return total >= MINUTE_S ? `${Math.floor(total / MINUTE_S)}m ${two(total % MINUTE_S)}s` : `${total}s`
}

function doingOf(tool) {
  const base = (path) => String(path ?? '').split('/').at(-1) ?? ''
  const map = {
    edit: () => (tool.diffs?.[0] ? `Editing ${base(tool.diffs[0].path)}` : 'Editing files'),
    delete: () => 'Removing files',
    move: () => 'Moving files',
    read: () => 'Reading files',
    search: () => 'Searching',
    execute: () => 'Running a command',
    fetch: () => 'Fetching',
    think: () => 'Thinking',
    compact: () => 'Compacting conversation'
  }
  return (map[tool.kind] ?? (() => tool.title || 'Using a tool'))()
}

const model = {
  linked: false,
  defs: [],
  agents: [],
  adapters: [],
  found: [],
  ignored: [],
  asked: false,
  teams: [],
  manageUrl: '',
  chats: [],
  activeChat: null,
  subagents: [],
  runs: [],
  entered: null,
  chatTools: new Map(),
  currentChat: null,
  routines: [],
  rproblems: [],
  rnote: null,
  skills: [],
  tools: {},
  memory: {},
  reviews: [],
  personas: [],
  settings: {},
  seenBg: new Map(),
  requestedTools: new Set()
}

function lookMap(defs) {
  const looks = assignLooks(defs.map((def) => clean(def.slug)))
  const out = new Map()
  for (let at = 0; at < defs.length; at += 1) {
    const def = defs[at]
    const base = looks[at]
    const face = AVATAR_FACES.includes(def.face) ? def.face : base.face
    const color = AVATAR_COLORS.includes(def.color) ? def.color : base.color
    out.set(clean(def.slug), { face, color })
  }
  return out
}

function colorNumber(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex ?? ''))
  return m ? parseInt(m[1], 16) : 0x64748b
}

function firstLine(text) {
  return String(text ?? '').split('\n')[0].trim()
}

function titleOf(chats, id) {
  return firstLine(chats.find((one) => one.id === id)?.title ?? 'Chat') || 'Chat'
}

function backgroundItems(now) {
  const chats = model.chats
  const names = Object.fromEntries(model.defs.map((def) => [def.slug, def.name]))
  const delegatedIds = new Set(chats.filter((one) => one.parent).map((one) => one.id))
  const inRun = new Set(model.runs.filter((one) => one.status === 'working').map((one) => one.chat))
  const list = []
  for (const one of model.subagents) {
    list.push({ id: `subagent:${one.chat}:${one.id}`, kind: 'subagent', title: one.name, parent: titleOf(chats, one.chat), chat: one.chat, startedAt: one.startedAt, status: one.status, ref: one.id, stop: '' })
  }
  for (const one of model.runs.filter((one) => one.status === 'working' && !delegatedIds.has(one.chat))) {
    list.push({ id: `run:${one.id}`, kind: 'run', title: firstLine(one.prompt), parent: one.chat ? titleOf(chats, one.chat) : (names[one.agent] ?? one.agent), chat: one.chat, startedAt: undefined, status: one.summary || 'In a worktree', ref: one.id, stop: 'run' })
  }
  for (const one of chats.filter((one) => one.running && one.parent)) {
    list.push({ id: `delegate:${one.id}`, kind: 'delegate', title: one.title || 'Chat', parent: titleOf(chats, one.parent), chat: one.id, startedAt: undefined, status: one.last || 'Working', ref: one.id, stop: 'cancel' })
  }
  for (const one of model.routines.filter((one) => one.running)) {
    list.push({ id: `routine:${one.id}`, kind: 'routine', title: one.name, parent: one.agent, chat: null, startedAt: undefined, status: one.trigger, ref: one.id, stop: '' })
  }
  for (const one of chats.filter((one) => one.running && one.slug !== null && one.id !== model.activeChat && !inRun.has(one.id))) {
    list.push({ id: `team:${one.id}`, kind: 'team', title: one.title || 'Chat', parent: names[one.slug] ?? one.slug, chat: one.id, startedAt: undefined, status: one.last || 'Working', ref: one.id, stop: 'cancel' })
  }
  const stamped = list.map((one) => ({ ...one, startedAt: one.startedAt ?? model.seenBg.get(one.id) ?? now }))
  model.seenBg = new Map(stamped.map((one) => [one.id, one.startedAt]))
  return stamped.sort((a, b) => a.startedAt - b.startedAt).map((one) => ({ ...one, elapsed: elapsedText(now - one.startedAt) }))
}

function recentMemory(view) {
  const at = Number(view.at)
  if (!Number.isFinite(at)) return ''
  return new Date(at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })
}

function snapshot() {
  const rows = ['snap']
  rows.push(`conn\t${flag(model.linked)}`)
  for (const row of model.adapters) rows.push(['adapter', clean(row.agent), clean(row.label), clean(row.state)].join('\t'))
  for (const one of model.agents) rows.push(['provider', clean(one.id), clean(one.label ?? one.id), flag(one.installed)].join('\t'))

  const looks = lookMap(model.defs)
  for (const def of model.defs) {
    const look = looks.get(clean(def.slug)) ?? { face: 'dot', color: '#64748b' }
    rows.push([
      'def',
      clean(def.slug),
      clean(def.name),
      clean(def.role),
      clean(def.provider),
      clean(def.state ?? 'active'),
      keep(def.instructions),
      num(colorNumber(look.color)),
      num(AVATAR_FACES.indexOf(look.face)),
      clean(def.face),
      clean(def.color),
      clean(def.source),
      clean(def.synced),
      clean(def.note)
    ].join('\t'))
  }

  for (const row of model.found) {
    const look = homeLook(slugOf(row.name))
    rows.push(['found', clean(row.ref), clean(row.name), clean(row.description), clean(row.appLabel), clean(row.model), (row.tools ?? []).map(clean).join(', '), keep(row.prompt), num(colorNumber(look.color)), num(AVATAR_FACES.indexOf(look.face))].join('\t'))
  }
  for (const row of model.ignored) {
    const look = homeLook(slugOf(row.name))
    rows.push(['ignored', clean(row.ref), clean(row.name), clean(row.description), clean(row.appLabel), num(colorNumber(look.color)), num(AVATAR_FACES.indexOf(look.face))].join('\t'))
  }
  rows.push(`asked\t${flag(model.asked)}`)

  for (const row of model.teams) rows.push(['team', clean(row.id), clean(row.name), clean(row.slug), clean(row.role), flag(row.active)].join('\t'))
  rows.push(`manage\t${clean(model.manageUrl)}`)

  rows.push(`activechat\t${clean(model.currentChat)}`)
  for (const row of model.chats) rows.push(['chat', clean(row.id), clean(row.slug), clean(row.title), clean(row.last), flag(row.running), flag(row.waiting), num(row.queued ?? 0), clean(row.parent)].join('\t'))
  for (const row of model.subagents) {
    rows.push(['subagent', clean(row.id), clean(row.chat), clean(row.name), clean(row.status), num(row.startedAt)].join('\t'))
    const tools = [...(model.chatTools.get(clean(row.chat))?.values() ?? [])]
    for (const tool of tools.filter((one) => one.parent === row.id)) {
      rows.push(['substep', clean(row.id), clean(doingOf(tool)), clean(tool.status)].join('\t'))
    }
  }
  for (const run of model.runs) {
    const files = Array.isArray(run.files) ? run.files : []
    rows.push([
      'run',
      clean(run.id),
      clean(run.chat),
      clean(run.agent),
      clean(run.branch),
      clean(run.prompt),
      clean(run.status),
      clean(run.summary),
      clean(run.note),
      clean(run.pr?.url ?? ''),
      num((run.plan ?? []).length),
      num(files.length)
    ].join('\t'))
    for (const entry of run.plan ?? []) rows.push(['runplan', clean(run.id), clean(entry)].join('\t'))
    for (const file of files) rows.push(['runfile', clean(run.id), clean(file.path), clean(file.kind)].join('\t'))
  }
  rows.push(['entered', model.entered ? clean(model.entered.run) : '', model.entered ? clean(model.entered.agent) : '', model.entered ? clean(model.entered.label) : '', model.entered ? flag(model.entered.following) : '0'].join('\t'))

  const now = Date.now()
  for (const one of backgroundItems(now)) {
    rows.push(['bg', clean(one.id), clean(one.kind), clean(one.title), clean(one.parent), clean(one.status), num(one.startedAt), clean(one.elapsed), clean(one.chat), clean(one.ref), one.stop].join('\t'))
  }

  rows.push(`rnote\t${clean(model.rnote)}`)
  for (const bad of model.rproblems) rows.push(['rproblem', clean(bad.id), clean(bad.problem)].join('\t'))
  for (const row of model.routines) {
    let next = ''
    try { next = nextText(row, now) } catch { next = '' }
    rows.push([
      'routine',
      clean(row.id),
      clean(row.name),
      flag(row.enabled),
      clean(row.trigger),
      clean(row.agent),
      (row.scope ?? []).map(clean).join(', '),
      next,
      num(row.runsToday ?? 0),
      num(row.runsPerDay ?? 0),
      flag(row.needsHost),
      clean(row.hook?.url ?? ''),
      clean(row.hook?.secret ?? ''),
      flag(row.running)
    ].join('\t'))
    for (const run of row.history ?? []) rows.push(['rhist', clean(row.id), ago(run.at, now), clean(runLine(run))].join('\t'))
  }

  for (const one of model.skills) rows.push(['skill', clean(one.name), clean(one.description), clean(one.source), clean(one.expires)].join('\t'))

  for (const agent of Object.keys(model.tools)) {
    const tools = model.tools[agent]
    if (!tools) continue
    rows.push(['toolshead', clean(agent), clean(tools.agent ?? agent)].join('\t'))
    for (const skill of tools.skills ?? []) rows.push(['tskill', clean(agent), clean(skill.name), clean(skill.where), clean(skill.load)].join('\t'))
    for (const server of tools.mcp ?? []) rows.push(['tmcp', clean(agent), clean(server.name), clean(server.source), clean(server.status)].join('\t'))
  }

  for (const slug of Object.keys(model.memory)) {
    const view = model.memory[slug]
    if (!view) continue
    rows.push(['memstart', clean(view.slug ?? slug), clean(view.notice), clean(view.agent?.file), clean(view.agent?.version), clean(view.shared?.file), clean(view.shared?.version)].join('\t'))
    const agentText = String(view.agent?.text ?? '')
    if (agentText !== '') for (const line of agentText.split('\n')) rows.push(['memline', clean(view.slug ?? slug), 'agent', clean(line)].join('\t'))
    const sharedText = String(view.shared?.text ?? '')
    if (sharedText !== '') for (const line of sharedText.split('\n')) rows.push(['memline', clean(view.slug ?? slug), 'shared', clean(line)].join('\t'))
    for (const row of view.pending ?? []) rows.push(['mempend', clean(view.slug ?? slug), clean(row.id), clean(row.scope), clean(row.taint), clean(row.line)].join('\t'))
    for (const row of view.recent ?? []) rows.push(['memrecent', clean(view.slug ?? slug), clean(row.id), clean(row.by), recentMemory(row), clean(row.status), clean(row.line)].join('\t'))
  }

  for (const note of model.reviews) {
    const look = homeLook(clean(note.persona))
    rows.push(['review', clean(note.id), clean(note.persona), clean(note.route), clean(note.severity), clean(note.status), clean(note.text), clean(note.source), clean(note.device), num(colorNumber(look.color)), num(AVATAR_FACES.indexOf(look.face))].join('\t'))
  }
  for (const one of model.personas) {
    const look = homeLook(clean(one.seed || one.slug))
    rows.push(['persona', clean(one.slug), clean(one.name), clean(one.goals), num(colorNumber(look.color)), num(AVATAR_FACES.indexOf(look.face))].join('\t'))
  }
  rows.push(`chatdetail\t${clean(model.settings['feegaInspect.chatDetail'] ?? 'conversation')}`)
  say(rows)
}

let scheduled = false
function schedule() {
  if (scheduled) return
  scheduled = true
  setTimeout(() => {
    scheduled = false
    snapshot()
  }, 0)
}

function requestTools() {
  for (const def of model.defs) {
    const provider = clean(def.provider)
    if (!provider || model.requestedTools.has(provider)) continue
    model.requestedTools.add(provider)
    send({ kind: 'agent-tools-ask', agent: provider })
  }
}

function updateToolsFrom(chatId, items) {
  const map = new Map()
  for (const item of items ?? []) {
    if (item?.kind === 'tool' && item.tool?.id) map.set(clean(item.tool.id), item.tool)
  }
  model.chatTools.set(chatId, map)
}

function reset() {
  model.linked = false
  model.defs = []
  model.agents = []
  model.adapters = []
  model.found = []
  model.ignored = []
  model.asked = false
  model.teams = []
  model.manageUrl = ''
  model.chats = []
  model.activeChat = null
  model.subagents = []
  model.runs = []
  model.entered = null
  model.chatTools = new Map()
  model.currentChat = null
  model.routines = []
  model.rproblems = []
  model.rnote = null
  model.skills = []
  model.tools = {}
  model.memory = {}
  model.reviews = []
  model.personas = []
  model.settings = {}
  model.seenBg = new Map()
  model.requestedTools = new Set()
  schedule()
}

let booted = false

function requestLists() {
  send({ kind: 'agent-defs-list' })
  send({ kind: 'agents-found-list' })
  send({ kind: 'routines-list' })
  send({ kind: 'ai-list' })
}

addEventListener('feega-engine', () => {
  const linked = Boolean(globalThis.feegaEngine?.linked)
  if (linked && !booted) {
    booted = true
    model.linked = true
    requestLists()
    schedule()
  } else if (!linked && booted) {
    booted = false
    reset()
  }
})

function toolEvent(message) {
  const chat = clean(message.chat ?? model.currentChat ?? '')
  if (!chat) return false
  const map = model.chatTools.get(chat) ?? new Map()
  const event = message.event ?? {}
  if (event.kind !== 'tool' || !event.tool?.id) return false
  map.set(clean(event.tool.id), event.tool)
  model.chatTools.set(chat, map)
  return true
}

addEventListener('feega-message', (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  switch (message.kind) {
    case 'agent-defs':
      model.defs = Array.isArray(message.agents) ? message.agents : []
      requestTools()
      schedule()
      break
    case 'ai-agents':
      model.agents = Array.isArray(message.agents) ? message.agents : []
      schedule()
      break
    case 'adapters':
      model.adapters = Array.isArray(message.rows) ? message.rows : []
      schedule()
      break
    case 'agents-found':
      model.found = Array.isArray(message.found) ? message.found : []
      model.ignored = Array.isArray(message.ignored) ? message.ignored : []
      model.asked = Boolean(message.asked)
      schedule()
      break
    case 'teams':
      model.teams = Array.isArray(message.teams) ? message.teams : []
      model.manageUrl = message.manageUrl ?? ''
      schedule()
      break
    case 'ai-chats':
      model.chats = Array.isArray(message.chats) ? message.chats : []
      model.activeChat = message.active ?? null
      schedule()
      break
    case 'ai-chat':
      model.currentChat = message.chat ?? null
      if (model.currentChat) updateToolsFrom(clean(model.currentChat), message.items ?? [])
      schedule()
      break
    case 'ai-event':
      if (toolEvent(message)) schedule()
      break
    case 'subagents':
      model.subagents = Array.isArray(message.subagents) ? message.subagents : []
      schedule()
      break
    case 'agent-runs':
      model.runs = Array.isArray(message.runs) ? message.runs : []
      schedule()
      break
    case 'agent-entered':
      model.entered = message.entered ?? null
      schedule()
      break
    case 'routines':
      model.routines = Array.isArray(message.routines) ? message.routines : []
      model.rproblems = Array.isArray(message.problems) ? message.problems : []
      model.rnote = message.note ?? null
      schedule()
      break
    case 'skill-proposals':
      model.skills = Array.isArray(message.skills) ? message.skills : []
      schedule()
      break
    case 'agent-tools':
      if (message.tools?.agent) model.tools[clean(message.tools.agent)] = message.tools
      schedule()
      break
    case 'memory':
      if (message.memory?.slug) model.memory[clean(message.memory.slug)] = message.memory
      schedule()
      break
    case 'reviews':
      model.reviews = Array.isArray(message.notes) ? message.notes : []
      schedule()
      break
    case 'personas':
      model.personas = Array.isArray(message.personas) ? message.personas : []
      schedule()
      break
    case 'settings':
      model.settings = message.values ?? {}
      schedule()
      break
    case 'swarm-cmd': {
      const cmd = message.cmd ?? {}
      let reply
      if (cmd.kind === 'stop') reply = { ok: true }
      else if (cmd.kind === 'report') reply = { ok: false, error: 'There is no finished test to report yet.' }
      else reply = { ok: false, error: 'Open Flows in Feega first: the test runs on its canvas.' }
      send({ kind: 'swarm-cmd-done', id: message.id, reply })
      break
    }
  }
})

function active() {
  return model.subagents.length > 0 || model.runs.some((one) => one.status === 'working') || model.chats.some((one) => one.running) || model.routines.some((one) => one.running)
}

setInterval(() => {
  if (!active()) return
  const rows = ['crewclock']
  for (const one of backgroundItems(Date.now())) rows.push(['bgt', clean(one.id), clean(one.elapsed)].join('\t'))
  say(rows)
}, 1000)

function boot() {
  if (!globalThis.feegaSay || !globalThis.blood) { setTimeout(boot, 30); return }
  snapshot()
}
setTimeout(boot, 30)
