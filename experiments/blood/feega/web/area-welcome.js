const welcomeClean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const welcomeBit = (v) => (v ? '1' : '0')
const welcomeOut = []
const welcomeFlush = () => {
  if (!globalThis.feegaSay) {
    return
  }
  while (welcomeOut.length) {
    globalThis.feegaSay('welcome', welcomeOut.shift())
  }
}
const welcomeSay = (rows) => {
  if (!rows.length) {
    return
  }
  if (globalThis.feegaSay) {
    globalThis.feegaSay('welcome', rows)
    return
  }
  welcomeOut.push(rows)
}
const welcomeJson = (value) => JSON.stringify(value)
const welcomeFlags = (value) => (Array.isArray(value) ? value.map(welcomeClean).filter(Boolean) : [])

const welcomeFrameworks = {
  sveltekit: 'SvelteKit',
  nuxt: 'Nuxt',
  astro: 'Astro',
  'react-router': 'React Router',
  next: 'Next.js',
  gatsby: 'Gatsby',
  angular: 'Angular',
  cra: 'Create React App',
  expo: 'Expo',
  vite: 'Vite'
}

const welcomeGoals = {
  interface: ['Change the UI', 'Click an element, edit it, and the code changes'],
  paths: ['Check the UX', 'See the main paths of the app as a map'],
  boards: ['Design freely', 'Moving posts in your colours, on a free board'],
  data: ['Work with data', 'See the data of the project, or bring in a CSV'],
  view: ['A view made for you', 'Numbers, a chart or a list you ask for']
}

const welcomeGoalOrder = ['interface', 'paths', 'boards', 'data', 'view']
const welcomeTry = {
  interface: ['Open the editor', 'Click a text on the page and change its size or colour on the right. The change lands in your code, and undo takes it back.'],
  paths: ['Open Flows', 'Click a screen on the map and ask me what a new visitor would find hard there.'],
  boards: ['Open the board', 'Double click the title of a post and write your own. Click its picture to change colours and speed on the right.'],
  data: ['Open Data', 'Look through the rows, then drop a CSV of yours in this chat.'],
  view: ['Open your view', 'Look at the view, then tell me what to add or remove.']
}
const welcomeMadeRows = [
  ['Paths', ['flows']],
  ['Board', ['board']],
  ['Data', ['data', 'view']]
]
const welcomeStepGoal = { flows: 'paths', board: 'boards', data: 'data', view: 'view' }
const welcomeShortGoal = { paths: 'paths', boards: 'boards', data: 'data', view: 'view' }

const welcomeState = {
  project: '',
  url: '',
  linked: false,
  welcome: null,
  routes: [],
  components: [],
  framework: '',
  server: 'stopped',
  serverReason: '',
  serverPhase: '',
  serverUrl: '',
  serverAttached: false,
  devStop: null,
  logs: [],
  account: { state: 'signed-out', email: '', role: '' },
  aiAgents: [],
  credits: null,
  adapters: [],
  foundAgents: [],
  support: [],
  profile: null,
  sign: null,
  invited: [],
  firstDue: false,
  desktop: { mode: 'off', name: '', folder: '', message: '', docs: '', email: '', recents: [] }
}

const welcomeLocal = (key) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const welcomeRemember = (key, value) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    return
  }
}

const welcomeFacts = () => {
  const w = welcomeState.welcome
  const pages = welcomeState.routes.filter((r) => r && r.dynamic === false && typeof r.route === 'string').map((r) => welcomeClean(r.route))
  const components = Array.isArray(w?.components)
    ? w.components.map((c) => ({ name: welcomeClean(c?.name), file: welcomeClean(c?.file) }))
    : welcomeState.components.map((c) => ({ name: welcomeClean(c?.name), file: welcomeClean(c?.file) }))
  return {
    framework: welcomeState.framework || null,
    pages,
    components,
    colours: [],
    fonts: [],
    dataFiles: Array.isArray(w?.dataFiles) ? w.dataFiles.map(welcomeClean) : [],
    running: welcomeState.server === 'running'
  }
}

const welcomeOnScreen = (facts) => facts.pages.length > 0 || (facts.running && facts.components.length > 0)

const welcomeFits = (id, facts) => {
  if (id === 'interface') {
    return welcomeOnScreen(facts)
  }
  if (id === 'paths') {
    return facts.running && welcomeOnScreen(facts)
  }
  return true
}

const welcomeStepSpec = (goal, facts, wish) => {
  if (goal === 'paths') {
    const count = Math.min(3, Math.max(facts.pages.length - 1, 1))
    return { id: 'flows', label: count === 1 ? 'Map the main path in Flows' : `Map ${count} main paths in Flows`, folder: '.feega/flows/', count }
  }
  if (goal === 'boards') {
    return { id: 'board', label: 'Make a board of posts with your colours, font and components', folder: '.feega/boards/', count: 1 }
  }
  if (goal === 'data') {
    const files = facts.dataFiles.slice(0, 2)
    return { id: 'data', label: files.length ? `Make a table of ${files.join(' and ')}` : 'Look for the data of this project and make a table of it', folder: '.feega/views/', count: files.length ? 1 : 0 }
  }
  if (goal === 'view') {
    const wishText = String(wish ?? '').trim()
    return wishText ? { id: 'view', label: `Make a view: ${wishText}`, folder: '.feega/views/', count: 1 } : null
  }
  return null
}

const welcomeStepsFor = (goals, refused, wish, facts) => {
  const out = []
  for (const goal of welcomeGoalOrder) {
    if (!goals.includes(goal)) {
      continue
    }
    const step = welcomeStepSpec(goal, facts, wish)
    if (!step || refused.includes(step.id)) {
      continue
    }
    out.push(step)
  }
  return out
}

const welcomeMadeLines = (made) => {
  const rows = []
  for (const [label, steps] of welcomeMadeRows) {
    for (const step of steps) {
      for (const one of Array.isArray(made?.[step]) ? made[step] : []) {
        const goal = welcomeStepGoal[step]
        rows.push({ label, name: welcomeClean(one?.name), goal, id: welcomeClean(one?.id) })
      }
    }
  }
  return rows
}

const welcomeFirstTry = (goals, made) => {
  const list = Array.isArray(goals) ? goals : []
  for (const goal of welcomeGoalOrder) {
    if (!list.includes(goal)) {
      continue
    }
    const step = { interface: null, paths: 'flows', boards: 'board', data: 'data', view: 'view' }[goal]
    if (step === null) {
      return { goal, id: '', label: welcomeTry[goal][0], text: welcomeTry[goal][1] }
    }
    const madeHere = Array.isArray(made?.[step]) ? made[step] : []
    if (madeHere.length > 0) {
      return { goal, id: welcomeClean(madeHere[0]?.id), label: welcomeTry[goal][0], text: welcomeTry[goal][1] }
    }
  }
  return null
}

const welcomePushWelcome = () => {
  const w = welcomeState.welcome
  if (!w) {
    welcomeSay([`welcome\tclosed\t0\t0\t0\t\t0\t0\t0\t\t`])
    return
  }
  const facts = welcomeFacts()
  const rows = [
    ['welcome', welcomeClean(w.phase ?? 'closed'), welcomeBit(w.scanned), welcomeBit(w.askOrigin), welcomeBit(Boolean(w.facts) || welcomeOnScreen(facts) || facts.running), welcomeClean(facts.framework ?? ''), facts.pages.length, facts.components.length, welcomeBit(facts.running), welcomeClean(w.note?.line ?? ''), welcomeClean(w.error ?? '')].join('\t')
  ]
  for (const id of welcomeGoalOrder) {
    rows.push(['goal', id, welcomeGoals[id][0], welcomeGoals[id][1], welcomeBit(welcomeFits(id, facts))].join('\t'))
  }
  for (const name of facts.dataFiles.slice(0, 2)) {
    rows.push(`data\t${name}`)
  }
  const missing = w.missing && typeof w.missing === 'object' ? w.missing : {}
  for (const id of ['flows', 'board', 'data', 'view']) {
    if (Number(missing[id]) > 0) {
      rows.push(['missing', id, Number(missing[id])].join('\t'))
    }
  }
  for (const row of welcomeMadeLines(w.made)) {
    rows.push(['made', row.label, row.name, row.goal, row.id].join('\t'))
  }
  const next = welcomeFirstTry(w.goals, w.made)
  rows.push(next ? `next\t${next.goal}\t${next.label}\t${next.text}\t${next.id}` : 'next')
  for (const app of Array.isArray(w.apps) ? w.apps : []) {
    rows.push(['clue', welcomeClean(app?.toolkit), welcomeClean(app?.label), welcomeClean(app?.why)].join('\t'))
  }
  welcomeSay(rows)
}

const welcomeFirstOpen = (project) => {
  const name = project || 'project'
  const done = welcomeLocal(`feega.firstrun.done.${name}`) !== null
  if (done) {
    welcomeSay(['first\tclosed'])
    return
  }
  const how = welcomeClean(welcomeLocal('feega.firstrun.how') ?? '')
  const flag = welcomeBit(welcomeLocal('feega.newProjectFlow') === '1')
  welcomeSay([`first\topen\t${how}\t${flag}`])
}

const welcomeFinishFirst = (what, how) => {
  const name = welcomeState.project || 'project'
  welcomeRemember(`feega.firstrun.done.${name}`, '1')
  if (what) {
    const mode = how === 'show me choices, I swipe' ? 'Show me choices, I will swipe.' : "Let's talk it through."
    welcomeSay([`first\tdraft\tI want to make a new app: ${welcomeClean(what)}. ${mode}`, 'first\tclosed'])
    return
  }
  welcomeSay(['first\tclosed'])
}

const welcomeHandleFirst = (m) => {
  if (m.op === 'what') {
    const text = welcomeClean(m.what)
    if (!text) {
      return
    }
    const how = welcomeLocal('feega.firstrun.how')
    if (how) {
      welcomeFinishFirst(text, how)
      return
    }
    welcomeSay(['first\tstep\t2'])
    return
  }
  if (m.op === 'how') {
    const how = m.how === 1 ? "let's talk" : 'show me choices, I swipe'
    welcomeRemember('feega.firstrun.how', how)
    welcomeFinishFirst(m.what, how)
    return
  }
  welcomeFinishFirst('', '')
}

const welcomeSetup = (m, socket) => {
  const facts = welcomeFacts()
  const goals = welcomeGoalOrder.filter((id) => Array.isArray(m.goals) && m.goals.includes(id))
  const refused = Array.isArray(m.refused) ? m.refused.map(welcomeClean) : []
  const wish = typeof m.wish === 'string' ? m.wish : ''
  const steps = welcomeStepsFor(goals, refused, wish, facts)
  const kind = m.kind === 'welcome-later' ? 'welcome-later' : 'welcome-start'
  welcomeSendOn(socket, { kind, ask: { goals, steps, facts, wish } })
}

const welcomeClipboard = (text) => {
  const clip = globalThis.navigator?.clipboard
  if (clip?.writeText) {
    void clip.writeText(text).catch(() => undefined)
  }
}

const welcomeCopyTimers = new Map()

const welcomeHandleCopy = (m, socket) => {
  const text = String(m.text ?? '')
  const key = welcomeClean(m.key)
  if (text) {
    welcomeSendOn(socket, { kind: 'copy', text })
    welcomeClipboard(text)
  }
  welcomeSay([`copied\t${key}`, 'snackbar\t1'])
  clearTimeout(welcomeCopyTimers.get('copied'))
  clearTimeout(welcomeCopyTimers.get('snack'))
  welcomeCopyTimers.set('copied', setTimeout(() => welcomeSay(['copied\t']), 1500))
  welcomeCopyTimers.set('snack', setTimeout(() => welcomeSay(['snackbar\t0']), 3000))
}

const welcomeDesktopRows = () => {
  const d = welcomeState.desktop
  const rows = [[`desktop`, welcomeClean(d.mode), welcomeClean(d.name), welcomeClean(d.folder), welcomeClean(d.message), welcomeClean(d.docs), welcomeClean(d.email)].join('\t')]
  for (const recent of Array.isArray(d.recents) ? d.recents : []) {
    rows.push(['recent', welcomeClean(recent?.name), welcomeClean(recent?.dir), welcomeAgoOf(recent?.at), welcomeBit(recent?.exists !== false)].join('\t'))
  }
  welcomeSay(rows)
}

const welcomeAgoOf = (at) => {
  const time = Number(at) || 0
  if (!time) {
    return 'today'
  }
  const days = Math.floor((Date.now() - time) / 86400000)
  if (days < 1) {
    return 'today'
  }
  if (days === 1) {
    return 'yesterday'
  }
  return days < 14 ? `${days} days ago` : `${Math.floor(days / 7)} weeks ago`
}

const welcomeDesktopAct = async (m) => {
  const act = welcomeClean(m.act)
  const arg = welcomeClean(m.arg)
  const bridge = globalThis.feegaDesktop?.home
  if (bridge) {
    if (act === 'pick') {
      const answer = await bridge.pickFolder([])
      if (answer && answer.ok === false) {
        welcomeSay([`msg\t${welcomeClean(answer.reason)}`])
      }
      return
    }
    if (act === 'open') {
      const answer = await bridge.open(arg, [], '')
      if (answer && answer.ok === false) {
        welcomeSay([`msg\t${welcomeClean(answer.reason)}`])
      }
      return
    }
    if (act === 'clone') {
      if (!arg) {
        welcomeSay(['msg\twrite the repository address first'])
        return
      }
      bridge.clone(arg)
      welcomeSay(['msg\tcloning the repository'])
      return
    }
    if (act === 'template') {
      bridge.template()
      return
    }
    if (act === 'cloud') {
      bridge.cloud()
      return
    }
    if (act === 'sign-in') {
      bridge.signIn()
      return
    }
    if (act === 'forget') {
      bridge.forget(arg)
      return
    }
    return
  }
  const own = globalThis.__bloodDesktop
  if (!own) {
    welcomeSay(['msg\tthe desktop host is not connected'])
    return
  }
  try {
    const answer = await own.act(act, arg || null)
    if (answer && answer.line) {
      welcomeSay([`msg\t${welcomeClean(answer.line)}`])
    }
  } catch (error) {
    welcomeSay([`msg\t${welcomeClean(error?.message ?? String(error))}`])
  }
}

const welcomeBindDesktop = () => {
  const bridge = globalThis.feegaDesktop?.home
  if (bridge) {
    const apply = (view) => {
      const recents = (Array.isArray(view?.recents) ? view.recents : []).map((one) => ({ dir: welcomeClean(one?.dir), name: welcomeClean(one?.name), at: Number(one?.at) || 0, exists: one?.exists !== false }))
      welcomeState.desktop = {
        mode: 'home',
        name: '',
        folder: '',
        message: '',
        docs: welcomeClean(view?.documents ?? ''),
        email: welcomeClean(view?.email ?? ''),
        recents
      }
      welcomeDesktopRows()
    }
    bridge.onState(apply)
    bridge.onArrival(() => {
      welcomeState.desktop = { ...welcomeState.desktop, mode: 'ready' }
      welcomeDesktopRows()
    })
    bridge.state().then(apply).catch(() => undefined)
    return
  }
  const own = globalThis.__bloodDesktop
  if (own) {
    const apply = (status) => {
      const recents = (Array.isArray(status?.recents) ? status.recents : []).map((one) => ({ dir: welcomeClean(one?.dir), name: welcomeClean(one?.name), at: Number(one?.at) || 0, exists: one?.exists !== false }))
      const next = { mode: welcomeClean(status?.mode ?? 'off'), name: welcomeClean(status?.name ?? ''), folder: welcomeClean(status?.folder ?? ''), message: welcomeClean(status?.message ?? ''), docs: welcomeClean(status?.documents ?? ''), email: '', recents }
      const changed = welcomeJson(next) !== welcomeJson(welcomeState.desktop)
      welcomeState.desktop = next
      if (changed) {
        welcomeDesktopRows()
      }
    }
    apply(own.status)
    addEventListener('blood-desktop', (event) => apply(event.detail))
  }
}

const welcomeNativeSocketSend = WebSocket.prototype.send
const welcomeSendOn = (socket, message) => {
  welcomeNativeSocketSend.call(socket, welcomeJson(message))
}
const welcomeSendObject = (message) => {
  globalThis.feegaSend?.(welcomeJson(message))
}
const welcomeHandleOutgoing = (message, socket) => {
  if (message.kind === 'welcome-desktop') {
    void welcomeDesktopAct(message)
    return true
  }
  if (message.kind === 'welcome-start' || message.kind === 'welcome-later') {
    welcomeSetup(message, socket)
    return true
  }
  if (message.kind === 'welcome-copy') {
    welcomeHandleCopy(message, socket)
    return true
  }
  if (message.kind === 'welcome-first') {
    welcomeHandleFirst(message)
    return true
  }
  return false
}
WebSocket.prototype.send = function send(data) {
  if (typeof data === 'string') {
    let message = null
    try {
      message = JSON.parse(data)
    } catch {
      message = null
    }
    if (message && typeof message === 'object' && typeof message.kind === 'string' && message.kind.startsWith('welcome-') && welcomeHandleOutgoing(message, this)) {
      return
    }
    if (message && typeof message === 'object' && message.kind === 'copy' && typeof message.text === 'string') {
      welcomeClipboard(message.text)
    }
  }
  return welcomeNativeSocketSend.call(this, data)
}
setTimeout(welcomeFlush, 0)

const welcomePushAccount = () => {
  const a = welcomeState.account
  welcomeSay([['account', welcomeClean(a.state), welcomeClean(a.email), welcomeClean(a.role)].join('\t')])
}

const welcomeSignRows = () => {
  const s = welcomeState.sign
  if (!s) {
    welcomeSay(['sign\tclosed'])
    return
  }
  const installed = (Array.isArray(s.installed) ? s.installed : []).map(welcomeClean).join(',')
  const bounced = (Array.isArray(s.bounced) ? s.bounced : []).map(welcomeClean).join(',')
  welcomeSay([
    ['sign', welcomeBit(s.asked), welcomeBit(s.login), Number(s.revision) || 0, welcomeClean(s.busy ?? ''), welcomeClean(s.synced ?? ''), welcomeClean(s.defaultBrowser ?? ''), welcomeClean(s.problem ?? ''), welcomeClean(s.chosen ?? ''), welcomeClean(s.tried?.browser ?? ''), welcomeClean(s.tried?.origin ?? ''), installed, bounced].join('\t')
  ])
}

const welcomePushAgents = () => {
  const rows = ['agents']
  for (const agent of welcomeState.aiAgents) {
    rows.push(['agent', welcomeClean(agent?.id), welcomeClean(agent?.label), welcomeBit(agent?.installed), welcomeClean(agent?.install)].join('\t'))
  }
  const c = welcomeState.credits
  rows.push(['credits', c ? Number(c.balance) || 0 : 0, welcomeBit(c?.enabled), welcomeClean(c?.buyUrl ?? ''), welcomeBit(c?.plan)].join('\t'))
  welcomeSay(rows)
}

const welcomePushOnboarding = () => {
  const p = welcomeState.profile
  const rows = ['onboarding']
  if (p) {
    const roles = (Array.isArray(p.roles) ? p.roles : []).map(welcomeClean).join(',')
    rows.push(['profile', welcomeBit(p.ask), welcomeBit(p.answered), welcomeBit(p.canInvite), welcomeClean(p.start?.title ?? ''), welcomeClean(p.start?.body ?? ''), welcomeClean(p.start?.links?.[0]?.label ?? ''), welcomeClean(p.start?.links?.[0]?.href ?? ''), roles].join('\t'))
  } else {
    rows.push('profile\t0\t0\t0\t\t\t\t\t')
  }
  rows.push(`found\t${welcomeState.foundAgents.map(welcomeClean).join(',')}`)
  rows.push(`support\t${welcomeState.support.map(welcomeClean).join(',')}`)
  for (const row of welcomeState.adapters) {
    rows.push(['adapter', welcomeClean(row?.agent), welcomeClean(row?.label), welcomeClean(row?.state), welcomeClean(row?.reason ?? '')].join('\t'))
  }
  for (const row of welcomeState.invited) {
    rows.push(['invited', welcomeClean(row?.email), welcomeBit(row?.ok), welcomeClean(row?.message ?? '')].join('\t'))
  }
  welcomeSay(rows)
}

const welcomePushServer = () => {
  const rows = [
    ['server', welcomeClean(welcomeState.server), welcomeClean(welcomeState.serverReason), welcomeClean(welcomeState.serverPhase), welcomeClean(welcomeState.serverUrl), welcomeBit(welcomeState.serverAttached)].join('\t')
  ]
  welcomeSay(rows)
}

const welcomePushLogs = () => {
  const rows = ['logs']
  for (const line of welcomeState.logs.slice(-14)) {
    rows.push(`log\t${welcomeClean(line)}`)
  }
  welcomeSay(rows)
}

const welcomePushDevStop = () => {
  const stop = welcomeState.devStop
  if (!stop) {
    welcomeSay(['devstop\t0'])
    return
  }
  welcomeSay([['devstop', 1, welcomeClean(stop.headline), welcomeClean(stop.detail), welcomeClean(stop.action?.kind ?? ''), welcomeClean(stop.action?.label ?? '')].join('\t')])
}

const welcomeHear = (text) => {
  welcomeFlush()
  let message = null
  try {
    message = JSON.parse(text)
  } catch {
    return
  }
  if (!message || typeof message !== 'object') {
    return
  }
  if (message.kind === 'app') {
    const next = welcomeClean(message.project)
    const changed = next !== welcomeState.project
    welcomeState.project = next
    welcomeState.url = welcomeClean(message.url)
    welcomeSay([`app\t${welcomeClean(message.project)}\t${welcomeClean(message.url)}`])
    if (changed) {
      welcomeFirstOpen(message.project)
    }
    return
  }
  if (message.kind === 'welcome') {
    welcomeState.welcome = message.welcome ?? null
    welcomePushWelcome()
    return
  }
  if (message.kind === 'routes') {
    welcomeState.routes = Array.isArray(message.routes) ? message.routes : []
    welcomePushWelcome()
    return
  }
  if (message.kind === 'components') {
    welcomeState.components = Array.isArray(message.components) ? message.components : []
    welcomePushWelcome()
    return
  }
  if (message.kind === 'settings') {
    const raw = welcomeClean(message.facts?.framework ?? '').toLowerCase()
    const named = welcomeFrameworks[raw]
    if (named) {
      welcomeState.framework = named
    }
    welcomePushWelcome()
    return
  }
  if (message.kind === 'server') {
    welcomeState.server = welcomeClean(message.state ?? 'stopped')
    welcomeState.serverReason = welcomeClean(message.reason ?? '')
    welcomeState.serverUrl = welcomeClean(message.info?.url ?? '')
    welcomeState.serverAttached = Boolean(message.info?.attached)
    welcomePushServer()
    welcomePushWelcome()
    return
  }
  if (message.kind === 'phase') {
    welcomeState.serverPhase = welcomeClean(message.text ?? '')
    welcomePushServer()
    return
  }
  if (message.kind === 'logs') {
    const lines = Array.isArray(message.lines) ? message.lines.map((one) => welcomeClean(one?.text ?? one)).filter(Boolean) : []
    welcomeState.logs = message.mode === 'append' ? [...welcomeState.logs, ...lines] : lines
    welcomeState.logs = welcomeState.logs.slice(-40)
    welcomePushLogs()
    return
  }
  if (message.kind === 'dev-stopped') {
    welcomeState.devStop = message.stop ?? null
    welcomePushDevStop()
    return
  }
  if (message.kind === 'account') {
    welcomeState.account = { state: welcomeClean(message.state ?? 'signed-out'), email: welcomeClean(message.email ?? ''), role: welcomeClean(message.role ?? '') }
    welcomePushAccount()
    return
  }
  if (message.kind === 'ai-agents') {
    welcomeState.aiAgents = Array.isArray(message.agents) ? message.agents : []
    welcomePushAgents()
    return
  }
  if (message.kind === 'ai-credits') {
    welcomeState.credits = message.credits ?? null
    welcomePushAgents()
    return
  }
  if (message.kind === 'adapters') {
    welcomeState.adapters = Array.isArray(message.rows) ? message.rows : []
    welcomePushOnboarding()
    return
  }
  if (message.kind === 'agents') {
    welcomeState.foundAgents = welcomeFlags(message.found)
    welcomePushOnboarding()
    return
  }
  if (message.kind === 'support') {
    welcomeState.support = welcomeFlags(message.done)
    welcomePushOnboarding()
    return
  }
  if (message.kind === 'profile') {
    welcomeState.profile = message.profile ?? null
    welcomePushOnboarding()
    return
  }
  if (message.kind === 'team-invited') {
    welcomeState.invited = Array.isArray(message.results) ? message.results : []
    welcomePushOnboarding()
    return
  }
  if (message.kind === 'browser-sign-in') {
    welcomeState.sign = message.sign ?? null
    welcomeSignRows()
    return
  }
}

addEventListener('feega-message', (event) => {
  const detail = event.detail
  welcomeHear(typeof detail === 'string' ? detail : welcomeJson(detail))
})

addEventListener('feega-engine', () => {
  welcomeFlush()
  const linked = Boolean(globalThis.feegaEngine?.linked)
  if (linked && !welcomeState.linked) {
    welcomeState.linked = true
    welcomeSendObject({ kind: 'ai-list' })
    welcomeSendObject({ kind: 'routes' })
  }
  if (!linked && welcomeState.linked) {
    welcomeState.linked = false
    welcomeState.welcome = null
    welcomeState.routes = []
    welcomeState.components = []
    welcomePushWelcome()
  }
  welcomeSay([`conn\t${welcomeBit(linked)}`])
})

welcomeSay(['conn\t0'])
welcomePushWelcome()
welcomePushAccount()
welcomePushAgents()
welcomePushOnboarding()
welcomePushServer()
welcomePushLogs()
welcomePushDevStop()
welcomeSignRows()
welcomeBindDesktop()

export {}
