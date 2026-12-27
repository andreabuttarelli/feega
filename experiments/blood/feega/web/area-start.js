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
  }
}

addEventListener('feega-message', (event) => {
  const detail = event.detail
  hear(typeof detail === 'string' ? detail : JSON.stringify(detail))
})

addEventListener('feega-engine', () => {
  const engine = globalThis.feegaEngine ?? {}
  if (engine.linked) return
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

addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || pageVisible()) return
  say(['menu-close'])
}, true)

function intercept(json, next) {
  let message = null
  try { message = JSON.parse(json) } catch {}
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

export {}
