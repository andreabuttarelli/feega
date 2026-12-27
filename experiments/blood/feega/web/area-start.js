const clean = (s) => String(s ?? '').replace(/[\t\n]+/g, ' ').trim()
const say = (rows) => { if (rows.length) globalThis.feegaSay?.('start', rows) }
const flag = (b) => (b ? '1' : '0')
const PROFILE_IDLE_MS = 2000
const LOGO_BOX = [8, 44, 16, 52]
const ADD_BOX = [8, 44, 96, 128]
const pageVisible = () => Boolean(globalThis.lastF?.surfaces?.some((s) => s.visible && s.slotId < 4))
const doneKey = (project) => `feega.firstrun.done.${clean(project) || 'project'}`
const firstDone = (project) => { try { return localStorage.getItem(doneKey(project)) !== null } catch { return false } }
const finishFirst = (project) => { try { localStorage.setItem(doneKey(project), '1') } catch { return } }

let firstProject = ''
let screen = 'editor'
let profileAsk = false
let profileAnswered = false
let profileSent = false
let profileShown = false
let profileTimer = 0
let changes = 0
let welcomed = false
let welcomePhase = 'closed'

function clearProfileTimer() {
  if (profileTimer) {
    clearTimeout(profileTimer)
    profileTimer = 0
  }
}

function canProfile() {
  return profileAsk && !profileAnswered && !profileSent && !profileShown && welcomePhase === 'closed' && (welcomed || changes > 0)
}

function fireProfile() {
  profileTimer = 0
  if (!canProfile() || !pageVisible()) return
  profileShown = true
  screen = 'profile'
  say(['show-profile'])
}

function scheduleProfile() {
  clearProfileTimer()
  if (!canProfile()) return
  profileTimer = setTimeout(fireProfile, PROFILE_IDLE_MS)
}

function pokeProfile() {
  if (profileTimer || canProfile()) scheduleProfile()
}

const GOALS = {
  interface: ['Change the UI', 'Click an element, edit it, and the code changes'],
  paths: ['Check the UX', 'See the main paths of the app as a map'],
  boards: ['Design freely', 'Moving posts in your colours, on a free board'],
  data: ['Work with data', 'See the data of the project, or bring in a CSV'],
  view: ['A view made for you', 'Numbers, a chart or a list you ask for']
}

const GOAL_ORDER = ['interface', 'paths', 'boards', 'data', 'view']

const SETTINGS = [
  ['feegaInspect.telemetry', 0, 'Anonymous usage counts', 0, true],
  ['feegaInspect.styling', 0, 'Write styles as', 1, 'auto', [['auto', 'Auto'], ['tailwind', 'Tailwind classes'], ['css', 'CSS']]],
  ['feegaInspect.devCommand', 1, 'Dev server command', 2, ''],
  ['feegaInspect.autoInstall', 1, 'Install dependencies automatically', 0, true],
  ['feegaInspect.defaultSize', 0, 'Default device', 1, 'full', [['full', 'Full'], ['desktop', 'Desktop'], ['tablet', 'Tablet'], ['phone', 'Phone']]],
  ['feegaInspect.keepServerAlive', 1, 'Keep the dev server after closing', 1, '10', [['0', 'Stop on close'], ['10', '10 minutes'], ['30', '30 minutes'], ['60', '1 hour']]],
  ['feegaInspect.syncSelection', 0, 'Show the selection in the editor', 0, true],
  ['feegaInspect.carryOn', 0, 'Carry my work to Cloud and my other computers', 0, false],
  ['feegaInspect.previewUnknown', 0, 'Preview edits with unknown impact', 0, true],
  ['feegaInspect.aiPermissions', 2, 'AI agent permissions', 1, 'auto', [['ask', 'Ask every time'], ['edits', 'Allow edits, ask for commands'], ['auto', 'Auto']]],
  ['feegaInspect.notifications', 3, 'Notifications', 0, true],
  ['feegaInspect.notifyFinished', 3, 'Notify when an agent finishes', 0, true],
  ['feegaInspect.notifyPermission', 3, 'Notify when an agent needs permission', 0, true],
  ['feegaInspect.notifyPhone', 3, 'Notify my phone', 0, true],
  ['feegaInspect.notifyReport', 3, 'Daily project report', 0, true],
  ['feegaInspect.routeGenerators', 1, 'Run route generators to find examples', 0, true],
  ['feegaInspect.chatDetail', 2, 'Chat detail', 1, 'conversation', [['conversation', 'Conversation'], ['steps', 'Steps'], ['full', 'Full']]],
  ['feega.agents.autoUpdate', 2, 'Update agent components', 0, true],
  ['feega.agents.keepRunning', 2, 'Agents keep running', 1, 'always', [['whileOpen', 'Only while the editor is open'], ['always', 'Even after the editor closes']]],
  ['feega.agents.keepAwake', 2, 'Keep the computer awake while agents work', 0, true],
  ['feega.agents.stayReachable', 2, 'Stay reachable from my phone', 0, false],
  ['feegaInspect.editDestination', 0, 'Where my edits go', 1, 'current-branch', [['current-branch', 'Current branch'], ['worktree', 'Separate worktree']]],
  ['feegaInspect.autoReplayFlows', 0, 'Replay flows after edits', 0, true],
  ['feegaInspect.relayUrl', 0, 'My relay', 2, ''],
  ['feegaInspect.motion', 0, 'Motion timeline (experimental)', 0, false],
  ['feegaInspect.figmaComponents', 0, 'Figma components', 0, true],
  ['feegaInspect.penpot', 0, 'Penpot import', 0, true],
  ['feegaInspect.layout', 0, 'Window layout', 1, 'chat', [['chat', 'Chat'], ['classic', 'Classic']]]
]

const escText = (s) => String(s ?? '').replace(/\r/g, '').replace(/\t/g, ' ').replace(/\n/g, '\\n')
const PERMISSION_WORDS = {
  selection: 'See which element you select',
  source: 'Read the source file of the selected element',
  project: 'Read facts about your project (TypeScript, public folder)',
  'edit.style': 'Change the styles of elements in your code',
  'edit.attributes': 'Change attributes of elements in your code',
  'edit.insert': 'Add new elements and component files to your code',
  'edit.dependency': 'Add packages to your package.json',
  'edit.asset': 'Add files to your project assets',
  'file.pick': 'Ask you to pick a file from your computer',
}
const wordsOfPermissions = (list) => (list ?? []).map((p) => (typeof p === 'string' && p.startsWith('network:') ? `Send requests to ${p.slice(8)}` : PERMISSION_WORDS[p] ?? String(p)))
const BUILT_IN_PLUGINS = [
  {
    id: 'feega.blobs', name: 'Blobs', version: '1.0.0', permissions: ['selection', 'edit.insert', 'edit.attributes'],
    summary: 'Add smooth blob shapes as inline SVG and edit their shape, gradient and animation.',
    description: 'Add a blob to the selected element: one inline SVG with a smooth closed path and its own gradient. Select it to change the shape (shuffle, points, irregularity), the gradient (linear or radial, two or three colours, angle), the animation (morph or drift, with a speed) and an optional blur, all from the right bar. The settings are stored as data attributes on the svg and the path is regenerated from them. Animation is plain CSS and SMIL, honours reduced motion and needs no script in your app. Works in Svelte, React, Vue, Astro and plain HTML. One undoable step.',
    credit: '', labels: ['By Feega'],
  },
  {
    id: 'feega.mesh-gradient', name: 'Mesh gradient', version: '1.0.0', permissions: ['selection', 'edit.style'],
    summary: 'Drag colour points over an element and get a plain CSS mesh gradient.',
    description: 'Select an element and add a mesh gradient. Four colour points appear over the preview: drag them to move them, pick one to change its colour, and set how far each colour spreads. The result is plain CSS, stacked radial gradients written to the same place a manual edit would go, and Undo reverts it in one step.',
    credit: '', labels: ['By Feega'],
  },
  {
    id: 'feega.object-3d', name: '3D object', version: '1.0.0', permissions: ['selection', 'project', 'edit.insert', 'edit.attributes', 'edit.dependency', 'edit.asset', 'file.pick'],
    summary: 'Add a cube, sphere, torus knot, 3D text or a .glb model and edit its material and lights.',
    description: 'Add a cube, sphere, torus knot, 3D text or your own .glb model to the selected element. Feega writes a small scene component and the three.js code into your project, adds the dependency, and lets you change material, lights, rotation and colour from the right bar. Everything is one undoable step you can review in Changes.',
    credit: '', labels: ['By Feega'],
  },
  {
    id: 'feega.shadergradient', name: 'ShaderGradient', version: '1.0.0', permissions: ['selection', 'source', 'project', 'edit.attributes', 'edit.insert', 'edit.dependency'],
    summary: 'Insert a ShaderGradient background and edit its type, colours, grain and motion props.',
    description: 'Select an element and add a ShaderGradient background, or select one that already holds a ShaderGradient and edit its type, colours, animation, grain, light and camera from the right bar. Feega adds the @shadergradient/react, @react-three/fiber and three packages to package.json when they are missing and writes a small component into your project. One undoable step you can review in Changes. ShaderGradient is released under the MIT licence. This plugin is a community plugin, not made or endorsed by ShaderGradient.',
    credit: 'Built on ShaderGradient · MIT', labels: ['Community', 'Unofficial'],
  },
  {
    id: 'feega.lucide-icons', name: 'Lucide icons', version: '1.0.0', permissions: ['project', 'edit.insert', 'network:cdn.jsdelivr.net', 'network:unpkg.com'],
    summary: 'Search the Lucide icon set and insert an icon with the size, stroke and colour you want.',
    description: 'Select an element, search the Lucide set of over 2,000 icons, pick one and set its size, stroke width and colour. Feega inserts it as a small component with the SVG inline, or, when the project already uses lucide-react, lucide-svelte or lucide-vue-next, as a component of that library. Nothing is added to package.json. Icons are downloaded from jsDelivr (unpkg as fallback) the first time they are shown, so the first use needs internet. One undoable step. Lucide is released under the ISC licence, Copyright Lucide Contributors (lucide.dev).',
    credit: 'Built on Lucide · ISC', labels: ['Community', 'Unofficial'],
  },
  {
    id: 'feega.brand-logos', name: 'Brand logos', version: '1.0.0', permissions: ['project', 'edit.insert', 'network:cdn.jsdelivr.net', 'network:unpkg.com'],
    summary: 'Search over 3,000 brand logos and insert one as inline SVG in its brand colour or yours.',
    description: 'Select an element, search over 3,000 brand logos, pick one and set its size and whether it keeps the official brand colour or follows the text colour. Feega inserts it as a small component with the SVG inline and an accessible title. Nothing is added to package.json. Logos are downloaded from jsDelivr (unpkg as fallback) the first time they are shown, so the first use needs internet. One undoable step. Logo shapes come from Simple Icons (CC0). The logos are trademarks of their owners: brand guidelines apply to how you use them.',
    credit: 'Built on Simple Icons · CC0', labels: ['Community', 'Unofficial'],
  },
  {
    id: 'feega.gradient-presets', name: 'Gradient presets', version: '1.0.0', permissions: ['selection', 'edit.style'],
    summary: 'Pick a subtle linear, radial or conic gradient from a curated gallery and apply it as a background.',
    description: 'Select an element and click a gradient from a gallery of 36 subtle, modern presets: linear, radial and conic. It is applied as the element background image, written as plain CSS in the same place a manual style edit goes. One undoable step. Remove gradient resets the background image.',
    credit: '', labels: ['By Feega'],
  },
  {
    id: 'feega.phosphor-icons', name: 'Phosphor icons', version: '1.0.0', permissions: ['project', 'edit.insert', 'network:cdn.jsdelivr.net', 'network:unpkg.com'],
    summary: 'Search the Phosphor icon set in six weights and insert an icon with the size and colour you want.',
    description: 'Select an element, search the Phosphor set of over 1,500 icons by name or tag, choose a weight (thin, light, regular, bold, fill or duotone), size and colour, and insert it. Feega writes a small component with the SVG inline, or, when the project already uses @phosphor-icons/react or @phosphor-icons/vue, a component of that library with the weight as a prop. Nothing is added to package.json. Icons are downloaded from jsDelivr (unpkg as fallback) the first time they are shown, so the first use needs internet. One undoable step. Phosphor Icons are released under the MIT licence, Copyright Phosphor Icons.',
    credit: 'Built on Phosphor Icons · MIT', labels: ['Community', 'Unofficial'],
  },
  {
    id: 'feega.post-shader', name: 'Post shader', version: '1.0.0', permissions: ['selection', 'edit.attributes'],
    summary: '', description: '', credit: '', labels: ['Community'],
  },
  {
    id: 'feega.heroicons', name: 'Heroicons', version: '1.0.0', permissions: ['project', 'edit.insert', 'network:cdn.jsdelivr.net', 'network:unpkg.com'],
    summary: 'Search Heroicons in outline, solid, mini and micro styles and insert one with your size and colour.',
    description: 'Select an element, search the 324 Heroicons, choose a style (outline, solid, mini or micro), size and colour, and insert it. Feega writes a small component with the SVG inline, or, when the project already uses @heroicons/react or @heroicons/vue, a component of that library, sized with width and height. Nothing is added to package.json. Icons are downloaded from jsDelivr (unpkg as fallback) the first time they are shown, so the first use needs internet. One undoable step. Heroicons are released under the MIT licence, Copyright Tailwind Labs, Inc.',
    credit: 'Built on Heroicons · MIT', labels: ['Community', 'Unofficial'],
  },
]
const PLUGIN_BADGES = { installed: ['Not reviewed'], dev: ['Dev', 'Not reviewed'], project: ['Project', 'Not reviewed'] }
const PLUGIN_REMOVABLE = { installed: true, dev: false, project: false }
const ROUTINE_OUTCOME = { proposed: 'Proposed a change', nothing: 'Nothing to change', failed: 'Failed', 'over-runs': 'Stopped: daily run cap', 'over-tokens': 'Stopped: daily token budget', 'agent-off': 'Skipped: agent is off', asked: 'Asked you first' }
const SKILL_HOW = { itself: 'loaded by the agent', listed: 'listed by Feega' }
const MINUTE_MS = 60000
const HOUR_MINUTES = 60
const DAY_MINUTES = 24 * 60
const rAgo = (at, now) => {
  const minutes = Math.max(0, Math.round((now - Date.parse(at)) / MINUTE_MS))
  if (minutes < 1) return 'now'
  if (minutes < HOUR_MINUTES) return `${minutes}m`
  return minutes < DAY_MINUTES ? `${Math.round(minutes / HOUR_MINUTES)}h` : `${Math.round(minutes / DAY_MINUTES)}d`
}
const rNext = (row, now) => {
  if (!row.enabled) return 'Off'
  if (row.next === null || row.next === undefined) return 'No schedule'
  const minutes = Math.max(0, Math.round((row.next - now) / MINUTE_MS))
  return minutes < 60 ? `Next in ${minutes} min` : `Next ${new Date(row.next).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`
}
const rRunLine = (run) => [ROUTINE_OUTCOME[run.outcome] ?? clean(run.outcome), run.tokens !== undefined ? `${run.tokens} tokens` : '', (run.proposals?.length ?? 0) > 0 ? `${run.proposals.length} proposal` : '', clean(run.note ?? '')].filter(Boolean).join(' · ')
const whenText = (at) => { try { return new Date(at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) } catch { return '' } }

const defRows = (defs) => {
  const rows = [`sdefs\t${defs.length}`]
  for (const d of defs) rows.push(`sdef\t${clean(d.slug)}\t${clean(d.name)}\t${clean(d.role)}\t${clean(d.provider)}\t${escText(d.instructions)}`)
  return rows
}
const providerRows = (agents) => {
  const rows = [`sproviders\t${agents.length}`]
  for (const a of agents) rows.push(`sprovider\t${clean(a.id)}\t${clean(a.label)}\t${flag(a.installed)}\t${clean(a.install)}`)
  return rows
}
const memoryRows = (memory) => {
  if (!memory) return []
  const rows = [`smem\t${clean(memory.slug)}\t${clean(memory.agent?.file)}\t${clean(memory.agent?.version)}\t${clean(memory.shared?.file)}\t${clean(memory.shared?.version)}\t${clean(memory.notice)}`]
  rows.push(`smem-agent\t${clean(memory.slug)}\t${escText(memory.agent?.text)}`)
  rows.push(`smem-shared\t${clean(memory.slug)}\t${escText(memory.shared?.text)}`)
  for (const row of memory.pending ?? []) rows.push(`smem-pending\t${clean(memory.slug)}\t${clean(row.id)}\t${clean(row.scope)}\t${clean(row.line)}\t${clean(row.taint)}`)
  for (const row of memory.recent ?? []) rows.push(`smem-recent\t${clean(memory.slug)}\t${clean(row.id)}\t${clean(row.by)}\t${clean(whenText(row.at))}\t${clean(row.status)}\t${clean(row.line)}`)
  return rows
}
const toolRows = (tools) => {
  const skills = tools.skills ?? []
  const mcp = tools.mcp ?? []
  const skillsLine = skills.length === 0 ? 'No skills loaded' : `${skills.length} ${skills.length === 1 ? 'skill' : 'skills'} loaded`
  const usable = mcp.filter((s) => s.status === 'added by Feega' || s.status === 'read by the agent').length
  const mcpLine = mcp.length === 0 ? 'No MCPs imported' : `${usable} ${usable === 1 ? 'MCP' : 'MCPs'} imported`
  const waiting = mcp.filter((s) => s.status === 'needs approval').length
  const off = mcp.filter((s) => s.status === 'disabled').length
  const note = [waiting ? `${waiting} need approval` : '', off ? `${off} disabled` : ''].filter(Boolean).join(', ')
  const rows = [`stools\t${clean(tools.agent)}\t${clean(skillsLine)}\t${clean(mcpLine)}\t${clean(note)}`]
  for (const s of skills) rows.push(`stool\tskill\t${clean(s.name)}\t${clean(s.where)}\t${clean(SKILL_HOW[s.load] ?? s.load)}`)
  for (const s of mcp) rows.push(`stool\tmcp\t${clean(s.name)}\t${clean(s.source)}\t${clean(s.status)}`)
  return rows
}
const appRows = (view) => {
  if (!view) return [`sapps-meta\t\t\t0\t`]
  const rows = [`sapps-meta\t${clean(view.step)}\t${clean(view.team)}\t${flag(view.canManage)}\t${clean(view.error)}`]
  for (const app of view.toolkits ?? []) rows.push(`sapp\t${clean(app.slug)}\t${clean(app.name)}\t${clean(app.description)}\t${clean(app.category)}\t${flag(app.recommended)}\t${flag(app.connected)}`)
  return rows
}
const pluginRows = (catalog, canInstall) => {
  const rows = [`splugins\t${flag(canInstall)}`]
  for (const problem of catalog?.problems ?? []) rows.push(`sproblem\t${clean(problem)}`)
  const disabled = catalog?.disabled ?? []
  for (const b of BUILT_IN_PLUGINS) rows.push(`splugin\t${b.id}\t${clean(b.name)}\t${b.version}\tbuiltin\t${flag(!disabled.includes(b.id))}\t0\t${b.labels.join('|')}\t\t${clean(b.summary)}\t${clean(b.credit)}\t${clean(b.description)}\t${clean(wordsOfPermissions(b.permissions).join('|'))}`)
  for (const p of catalog?.plugins ?? []) {
    if (BUILT_IN_PLUGINS.some((b) => b.id === p.id)) continue
    const kind = p.origin === 'dev' ? 'dev' : p.origin === 'project' ? 'project' : 'installed'
    rows.push(`splugin\t${clean(p.id)}\t${clean(p.name)}\t${clean(p.version)}\t${kind}\t${flag(p.enabled)}\t${flag(PLUGIN_REMOVABLE[kind])}\tCommunity\t${(PLUGIN_BADGES[kind] ?? []).join('|')}\t\t\t\t${clean((p.words ?? []).join('|'))}`)
  }
  return rows
}
const routineRows = (message) => {
  const list = Array.isArray(message.routines) ? message.routines : []
  const rows = [`sroutines\t${list.length}\t${clean(message.note ?? '')}`]
  for (const bad of message.problems ?? []) rows.push(`sroutine-problem\t${clean(bad.id)}\t${clean(bad.problem)}`)
  const now = Date.now()
  for (const row of list) {
    const scope = Array.isArray(row.scope) ? row.scope.join(', ') : clean(row.scope ?? '')
    rows.push(`sroutine\t${clean(row.id)}\t${clean(row.name)}\t${flag(row.enabled)}\t${clean(row.trigger)}\t${clean(row.agent)}\t${clean(scope)}\t${clean(rNext(row, now))}\t${row.runsToday ?? 0}\t${row.runsPerDay ?? 0}\t${clean(row.hook?.url ?? '')}\t${clean(row.hook?.secret ?? '')}\t${flag(row.needsHost)}\t${flag(row.running)}`)
    for (const run of row.history ?? []) rows.push(`srun\t${clean(row.id)}\t${rAgo(run.at, now)}\t${clean(rRunLine(run))}\t${clean(run.at)}`)
  }
  return rows
}
const backupRows = (message) => {
  const rows = [`sbackups\t${flag(message.unsafe)}`]
  for (const snap of message.snapshots ?? []) rows.push(`ssnapshot\t${clean(snap.id)}\t${clean(whenText(snap.at))}\t${clean(snap.reason)}\t${snap.files ?? 0}\t${clean(snap.place)}`)
  return rows
}

let linked = false
let editorMenu = false
let pendingPanel = ''
const agentDefs = []

const SETTINGS_PANEL_BY_CONTROL = {
  'agent memory': 'memory',
  'connect apps': 'apps',
  routines: 'routines',
  'browse plugins': 'plugins',
  'connect your agent': 'agent',
}

function controlLabelAt(x, y) {
  const list = globalThis.lastF?.controls ?? []
  let found = ''
  for (const control of list) {
    if (!control || !control.rect || !control.name) continue
    const [cx, cy, cw, ch] = control.rect
    if (x >= cx && x <= cx + cw && y >= cy && y <= cy + ch) found = String(control.name)
  }
  return found
}

function primaryAgent() {
  const designer = agentDefs.find((one) => one.slug === 'designer')
  if (designer) return designer
  if (agentDefs.length > 0) return agentDefs[0]
  return { slug: 'designer', name: 'Feego', provider: 'claude' }
}

function openSettingsPanel(kind) {
  if (kind === 'agent') {
    const one = primaryAgent()
    say([`settings-open\tagent\t${clean(one.slug)}`])
    globalThis.feegaSend?.(JSON.stringify({ kind: 'settings-agent-open', slug: clean(one.slug), provider: clean(one.provider) }))
    return
  }
  if (kind === 'memory') {
    const one = primaryAgent()
    say([`settings-open\tmemory\t${clean(one.slug)}\t${clean(one.name)}`])
    globalThis.feegaSend?.(JSON.stringify({ kind: 'memory-ask', slug: clean(one.slug) }))
    return
  }
  if (kind === 'apps') {
    say(['settings-open\tapps'])
    globalThis.feegaSend?.(JSON.stringify({ kind: 'apps-list', filter: { search: '', category: 'all' } }))
    return
  }
  if (kind === 'routines') {
    say(['settings-open\troutines'])
    globalThis.feegaSend?.(JSON.stringify({ kind: 'routines-list' }))
    return
  }
  if (kind === 'plugins') { say(['settings-open\tplugins']) }
}

const onWelcome = (m) => {
  const w = m.welcome
  if (!w) return
  const phase = clean(w.phase)
  if ((welcomePhase === 'ready' || welcomePhase === 'partial') && phase === 'closed') {
    welcomed = true
    scheduleProfile()
  }
  welcomePhase = phase
  const facts = w.facts
  const pages = Array.isArray(facts?.pages) ? facts.pages.length : 0
  const components = Array.isArray(facts?.components) ? facts.components.length : 0
  const running = Boolean(facts?.running)
  const onScreen = pages > 0 || (running && components > 0)
  const fit = { interface: onScreen, paths: running && onScreen, boards: true, data: true, view: true }
  const rows = [`welcome\t${clean(w.phase)}\t${flag(w.scanned)}\t${flag(w.askOrigin)}\t${flag(Boolean(facts))}\t${clean(facts?.framework)}\t${pages}\t${components}\t${flag(running)}\t${clean(w.note?.line ?? w.error)}`]
  for (const id of GOAL_ORDER) {
    if (!fit[id]) continue
    rows.push(`goal\t${id}\t${GOALS[id][0]}\t${GOALS[id][1]}`)
  }
  say(rows)
}

const onProfile = (m) => {
  const p = m.profile
  if (!p) return
  profileAsk = Boolean(p.ask)
  profileAnswered = Boolean(p.answered)
  profileSent = false
  if (!profileAsk || profileAnswered) {
    clearProfileTimer()
    if (screen === 'profile') screen = 'editor'
    profileShown = false
  } else {
    scheduleProfile()
  }
  say([`profile\t${flag(p.ask)}\t${flag(p.answered)}\t${flag(p.pending)}\t${flag(p.canInvite)}\t${clean(p.start?.title)}\t${clean(p.start?.body)}\t${clean(p.start?.links?.[0]?.label)}\t${clean(p.start?.links?.[0]?.href)}`])
}

const onNotices = (m) => {
  const n = m.notices ?? {}
  const rows = [`notice\t${clean(n.update)}\t${clean(n.whatsNew?.version)}\t${clean(m.updateHow)}\t${flag(n.askEmail)}`]
  for (const line of n.whatsNew?.highlights ?? []) rows.push(`news\t${clean(line)}`)
  say(rows)
}

const onSettings = (m) => {
  const values = m.values ?? {}
  const facts = m.facts ?? {}
  const rows = [`settings\t${clean(facts.version)}\t${clean(facts.framework)}\t${clean(facts.styling)}`]
  for (const [key, group, label, kind, fallback, choices] of SETTINGS) {
    const value = Object.prototype.hasOwnProperty.call(values, key) ? values[key] : fallback
    if (kind === 0) {
      rows.push(`setting\t${key}\t${group}\t${label}\t0\t${flag(Boolean(value))}\t${value ? 'on' : 'off'}\t\t`)
    } else if (kind === 1) {
      const picked = choices.find(([v]) => v === String(value)) ?? choices[0]
      rows.push(`setting\t${key}\t${group}\t${label}\t1\t${clean(picked[0])}\t${clean(picked[1])}\t${choices.map(([v]) => clean(v)).join('|')}\t${choices.map(([, l]) => clean(l)).join('|')}`)
    } else {
      rows.push(`setting\t${key}\t${group}\t${label}\t2\t${clean(value)}\t${clean(value)}\t\t`)
    }
  }
  say(rows)
}

function hear(text) {
  let message
  try { message = JSON.parse(text) } catch { return }
  if (!message || typeof message !== 'object') return
  if (message.kind === 'app') {
    firstProject = clean(message.project)
    const rows = [`app\t${firstProject}\t${clean(message.url)}`]
    if (!firstProject) {
      if (screen !== 'home') {
        screen = 'home'
        rows.push('open')
      }
    } else if (!firstDone(firstProject)) {
      if (screen !== 'first' && screen !== 'profile') {
        screen = 'first'
        rows.push('first')
      }
    } else if (screen === 'home' || screen === 'first') {
      screen = 'editor'
      rows.push('close')
      pokeProfile()
    }
    say(rows)
  } else if (message.kind === 'history') {
    changes = Array.isArray(message.changes) ? message.changes.length : 0
    if (changes > 0) scheduleProfile()
  } else if (message.kind === 'account') {
    say([`account\t${clean(message.state)}\t${clean(message.email)}\t${clean(message.role)}`])
  } else if (message.kind === 'welcome') {
    onWelcome(message)
  } else if (message.kind === 'profile') {
    onProfile(message)
  } else if (message.kind === 'notices') {
    onNotices(message)
  } else if (message.kind === 'support') {
    say([`support\t${(message.done ?? []).map(clean).join(',')}`])
  } else if (message.kind === 'agents') {
    say([`agents\t${(message.found ?? []).map(clean).join(',')}`])
  } else if (message.kind === 'settings') {
    onSettings(message)
  } else if (message.kind === 'teams') {
    say([`teams\t${(message.teams ?? []).map((t) => clean(t.name)).join('|')}\t${clean(message.manageUrl)}`])
  } else if (message.kind === 'github') {
    say([`github\t${clean(message.menu?.link)}\t${clean(message.menu?.login)}\t${clean(message.menu?.settingsUrl)}`])
  } else if (message.kind === 'star-prompt') {
    say([`star\t${flag(message.allowed)}`])
  } else if (message.kind === 'carry') {
    const view = message.view ?? {}
    const notice = view.notice?.line ?? view.notice?.text ?? ''
    say([`carry\t${clean(view.consent)}\t${clean(notice)}`])
  } else if (message.kind === 'agent-defs') {
    agentDefs.length = 0
    for (const def of message.agents ?? []) agentDefs.push(def)
    say(defRows(agentDefs))
  } else if (message.kind === 'ai-agents') {
    say(providerRows(Array.isArray(message.agents) ? message.agents : []))
  } else if (message.kind === 'memory') {
    say(memoryRows(message.memory))
  } else if (message.kind === 'agent-tools') {
    if (message.tools) say(toolRows(message.tools))
  } else if (message.kind === 'connected-apps') {
    say(appRows(message.view ?? null))
  } else if (message.kind === 'plugins') {
    say(pluginRows(message.catalog ?? null, Boolean(message.canInstall)))
  } else if (message.kind === 'routines') {
    say(routineRows(message))
  } else if (message.kind === 'settings-backups') {
    say(backupRows(message))
  }
}

addEventListener('feega-message', (event) => {
  const detail = event.detail
  hear(typeof detail === 'string' ? detail : JSON.stringify(detail))
})

addEventListener('feega-engine', () => {
  const engine = globalThis.feegaEngine ?? {}
  const up = Boolean(engine.linked)
  if (up !== linked) {
    linked = up
    say([`settings-link\t${flag(up)}`])
  }
  if (up) {
    try { globalThis.feegaSend?.(JSON.stringify({ kind: 'agent-defs-list' })) } catch {}
    return
  }
  screen = 'home'
  firstProject = ''
  clearProfileTimer()
  profileShown = false
  say(['open'])
})

function inBox(event, box) {
  const [x0, x1, y0, y1] = box
  return event.clientX >= x0 && event.clientX <= x1 && event.clientY >= y0 && event.clientY <= y1
}

addEventListener('pointermove', pokeProfile, true)

addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || !event.isPrimary) return
  const editor = pageVisible()
  pendingPanel = ''
  if (editor && !editorMenu) {
    const kind = SETTINGS_PANEL_BY_CONTROL[controlLabelAt(event.clientX, event.clientY)]
    if (kind) pendingPanel = kind
  }
  if (!editor && inBox(event, LOGO_BOX)) {
    event.preventDefault()
    event.stopImmediatePropagation()
    pokeProfile()
    say(['menu-toggle'])
    return
  }
  if (editor && inBox(event, ADD_BOX)) {
    event.preventDefault()
    event.stopImmediatePropagation()
    clearProfileTimer()
    screen = 'home'
    say(['open'])
    return
  }
  pokeProfile()
}, true)

addEventListener('pointerup', (event) => {
  if (event.button !== 0 || !event.isPrimary || !pendingPanel) return
  const kind = pendingPanel
  pendingPanel = ''
  openSettingsPanel(kind)
})

addEventListener('pointercancel', () => { pendingPanel = '' })

addEventListener('keydown', (event) => {
  if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key === ',') {
    event.preventDefault()
    if (pageVisible()) {
      editorMenu = true
      say(['open-editor-menu'])
    } else {
      say(['menu-toggle'])
    }
    return
  }
  if (event.key !== 'Escape') return
  if (pageVisible()) {
    if (editorMenu) {
      event.preventDefault()
      editorMenu = false
    }
    say(['settings-close'])
    return
  }
  say(['menu-close'])
}, true)

function intercept(json, next) {
  let message = null
  try { message = JSON.parse(json) } catch {}
  if (message && message.kind === 'settings-copy') {
    try { navigator.clipboard?.writeText(String(message.text ?? '')) } catch {}
    return
  }
  if (message && message.kind === 'settings-agent-open') {
    const slug = String(message.slug ?? '')
    const provider = String(message.provider ?? '')
    if (slug && typeof next === 'function') next(JSON.stringify({ kind: 'memory-ask', slug }))
    if (provider && typeof next === 'function') next(JSON.stringify({ kind: 'agent-tools-ask', agent: provider }))
    return
  }
  if (message && message.kind === 'first-run-done') {
    finishFirst(message.project || firstProject)
    if (screen === 'first') screen = 'editor'
    return
  }
  if (message && (message.kind === 'profile-answer' || message.kind === 'profile-skip')) {
    profileSent = true
    profileShown = false
    clearProfileTimer()
    if (screen === 'profile') screen = 'editor'
  }
  if (typeof next === 'function') next(json)
}

const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'feegaSend')
let storedSend = descriptor && !descriptor.get && !descriptor.set ? descriptor.value : null
const sendOf = () => (descriptor && descriptor.get ? descriptor.get.call(globalThis) : storedSend)

Object.defineProperty(globalThis, 'feegaSend', {
  configurable: true,
  get: () => {
    const next = sendOf()
    return typeof next === 'function' ? (json) => intercept(json, next) : next
  },
  set: (fn) => {
    if (descriptor && descriptor.set) descriptor.set.call(globalThis, fn)
    else storedSend = fn
  },
})

function bootLink() {
  if (!globalThis.blood || !globalThis.feegaSay || !globalThis.feegaSend) { setTimeout(bootLink, 30); return }
  linked = Boolean(globalThis.feegaEngine?.linked)
  say([`settings-link\t${flag(linked)}`])
}
setTimeout(bootLink, 30)

export {}
