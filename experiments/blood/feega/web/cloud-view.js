export const Runtime = { Join: 'join', BrowserVm: 'browser_vm', Sandbox: 'sandbox' }
export const Requested = { None: 'none', Browser: 'browser', Sandbox: 'sandbox' }

export const runtimeOf = ({ existingSid, sandboxAllowed, requested, defaultRuntime }) => {
  if (existingSid !== null) return { runtime: Runtime.Join, sid: existingSid }
  if (!sandboxAllowed) return { runtime: Runtime.BrowserVm }
  if (requested === Requested.Browser) return { runtime: Runtime.BrowserVm }
  if (requested === Requested.Sandbox) return { runtime: Runtime.Sandbox }
  if (defaultRuntime === Runtime.BrowserVm) return { runtime: Runtime.BrowserVm }
  return { runtime: Runtime.Sandbox }
}

export const Phase = { Opening: 'opening', Slow: 'slow', Ready: 'ready', NoApp: 'ready-no-app', Warning: 'warning', Asleep: 'asleep', Failed: 'failed', Blocked: 'blocked' }
export const Action = { None: 'none', OpenEditor: 'open_editor', Stay: 'stay', Wake: 'wake', Retry: 'retry', Swap: 'swap', ConnectGithub: 'connect_github', Dashboard: 'dashboard', EnvVars: 'env_vars', Upgrade: 'upgrade', BuyCredits: 'buy_credits', Stop: 'stop' }

export const BarAction = { Connect: 'connect', Allow: 'allow', Retry: 'retry', Download: 'download', Meant: 'meant' }
export const Alert = { Blocking: 'blocking', Notice: 'notice', AskTeam: 'ask_team' }
export const Step = { Show: 'show', Retry: 'retry' }
export const Failure = { Request: 'request', Machine: 'machine' }
export const NONE_SPENT = { [Failure.Request]: 0, [Failure.Machine]: 0 }
export const StopAnswer = { Stopped: 'stopped', Unsaved: 'unsaved', Failed: 'failed' }

const SECOND = 1000
export const SLOW_PHASE_MS = 90 * SECOND
export const STOPPING_SLOW_MS = 180 * SECOND
export const AUTO_RETRIES = 1
export const RETRY_WAIT_MS = 4000
export const MAX_REOPENS = 2

const MS_PER_SECOND = 1000
const LIVE = 'Your project is live.'
const HOST_OFFLINE = 'Host offline. Read only.'
const SERVER_ERROR_FROM = 500
const CLIENT_ERROR_FROM = 400
const REFUSED = 'refused'
const ERROR_ID = /^[0-9a-f]{16}$/
const DASHBOARD_PATH = '/app'
const VARIABLE_TOKEN = '{variable}'
const VARIABLE_NAME = /^[A-Z_][A-Z0-9_]*$/
const ANONYMOUS_VARIABLE = 'A variable'
const BILLING_PATH = '/app/settings/billing'
const GITHUB_CONNECT_ENDPOINT = '/api/cloud/github'
const SANDBOX_PATH = '/app/sandbox'
const ENV_PATH = '/app/env'
const BACKOFF_BASE_MS = 2000
const BACKOFF_MAX_MS = 30_000
const NOT_OPENED = 'This did not open.'
const TRYING_AGAIN = 'trying again'
const BOOT_POLL_MS = 1500
const STEADY_POLL_MS = 4000
const STARTING_APP = 'starting the app'
const OPENING_MESSAGE = 'creating the sandbox'
const SERVING = new Set(['running', 'warning'])
const STARTS_FROM = new Set([null, 'stopped', 'failed', 'deleted'])
const STAGE_MESSAGE = { creating: 'creating the sandbox', installing: 'fetching the repository', starting: 'installing and starting', stopping: 'saving your last changes, then opening' }
const STOP_PATH = '/api/cloud/sandbox/stop'
const CONFLICT = 409
const DAY_MS = 86_400_000
const MINUTE_MS = 60_000
const FAILURES_BEFORE_BAR = 3
const PRIVATE_TITLE = 'Saved with Feega. This repo is public, so it goes to GitHub only when you say so.'
const NOT_CONNECTED = 'github-not-connected'
const NO_WRITE = 'no-write'
const NO_WRITE_ASKED = 'no-write:asked'
const MISSING_WORDS = /undefined|not configured|not set|missing|required|non configurata|non impostata|mancante/i
const VARIABLE = /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g
const TEAM_MESSAGE = "The team needs to add this site's keys."
const KEYS_TITLE = 'this site needs its keys'
const KEYS_LEAD = 'They live in a file called .env, next to your code.'
const SERVER_ERROR = 500
const BRANCH_IN_LINK = /\/tree\/(.+)$/
const GITHUB_URL = /github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?(?:\/tree\/([^/?#]+))?\/?$/

const blocked = (message, action = Action.None) => ({ message, action })

const BY_ERROR = {
  github_not_connected: blocked('Connect GitHub to open this project', Action.ConnectGithub),
  view_only: blocked('You are not a member of this project. Ask its team for edit access.', Action.Dashboard),
  project_not_found: blocked('This project does not exist or you cannot see it.', Action.Dashboard),
  invalid_project: blocked('This project link is not valid.', Action.Dashboard),
  project_has_no_repo: blocked('This project has no repository to open.', Action.Dashboard),
  sandbox_not_configured: blocked('Feega Cloud sandboxes are not set up yet.')
}

const BY_REFUSAL = {
  out_of_credits: blocked("You used this month's credits.", Action.BuyCredits),
  needs_plan: blocked('Cloud sandboxes run your app in the browser from any device, part of Feega Cloud.', Action.Upgrade),
  not_allowed: blocked('Feega Cloud is not enabled for your team.'),
  killed: blocked('Sandboxes are switched off by Feega right now.'),
  unconfigured: blocked('Feega Cloud sandboxes are not set up yet, so none can start.'),
  cap_daily: blocked('Your team reached its daily sandbox limit. Try again tomorrow.'),
  cloud_full: blocked('Cloud is full for today.'),
  no_machines: blocked('Every Cloud machine is in use right now. Your work is saved. Try again in a few minutes.'),
  cap_monthly: blocked('Your team reached its monthly sandbox limit.'),
  email_unconfirmed: blocked('Confirm your email to open a sandbox.'),
  account_too_new: blocked('Sandboxes open 24 hours after sign-up, or right away on Feega Cloud.'),
  too_many_starts: blocked('This project failed to start three times in a row. Try again in a few minutes.'),
  unsaved_changes: blocked('Another sandbox has unsaved changes. Save them, then try again.'),
  no_commit: blocked('This project has no commit to open yet.'),
  paused_review: blocked('Sandboxes are paused for your account while we review its use.'),
  limit_concurrent: blocked('You have reached the number of sandboxes that can run at once. Stop one first.'),
  limit_daily: blocked('You used your sandbox hours for today. Try again later.'),
  env_unreadable: blocked(`${VARIABLE_TOKEN} is unreadable. Replace it in Environment variables.`, Action.EnvVars)
}

const HEADLINE = {
  host: 'Could not install the Feega host.',
  tarball: 'Could not download the repository.',
  start: 'The project did not start.',
  share: 'The project started but never went live.',
  create: NOT_OPENED,
  wake: 'The sandbox could not wake.',
  bootstrap: NOT_OPENED
}

const sentence = (headline, reason) => (reason ? `${headline} ${reason}` : headline)
export const failureText = ({ stage, reason }) => sentence((stage && HEADLINE[stage]) || NOT_OPENED, reason)
const emptyEnv = (env) => (env?.length ? ` Empty in .env: ${env.join(', ')}.` : '')
export const appNotice = (app) => (app?.state === 'down' ? `${sentence('The app is not running.', app.reason)}${emptyEnv(app.env)}` : null)
const unknownRefusal = (why) => blocked(`Not available right now (${why.replace('_', ' ')}).`)
const UNKNOWN_CLIENT_ERROR = blocked('This request was refused.', Action.Dashboard)
const TRANSIENT = { message: 'That did not work.', action: Action.Retry }
const asleep = (member) => (member ? { phase: Phase.Asleep, message: 'Paused to save resources. Wake it to keep editing.', action: Action.Wake } : { phase: Phase.Asleep, message: HOST_OFFLINE, action: Action.None })

function baseViewOf({ state, warnInMs, member, opening, settled = true, tryingAgain, gaveUp = false, failure, app = null, sid = null }) {
  if (state !== null && state in STAGE_MESSAGE) return { phase: Phase.Opening, message: STAGE_MESSAGE[state], action: Action.None }
  if (tryingAgain) return { phase: Phase.Opening, message: TRYING_AGAIN, action: Action.None }
  if (opening || !settled) return { phase: Phase.Opening, message: OPENING_MESSAGE, action: Action.None }
  if (state === 'failed' || gaveUp) return { phase: Phase.Failed, message: failure ? failureText(failure) : NOT_OPENED, action: member ? Action.Retry : Action.None }
  if (state !== null && SERVING.has(state) && warnInMs !== null) return { phase: Phase.Warning, message: `Stops in ${Math.ceil(warnInMs / MS_PER_SECOND)} s`, action: member ? Action.Stay : Action.None }
  if (state !== null && SERVING.has(state) && app?.state === 'starting') return { phase: Phase.Opening, message: STARTING_APP, action: Action.None }
  if (state !== null && SERVING.has(state) && app?.state === 'down') {
    const apps = member ? (app.apps ?? []) : []
    return { phase: Phase.NoApp, message: apps.length ? `This repository holds ${apps.length} apps. Pick the one to open.` : (appNotice(app) ?? ''), action: Action.OpenEditor, ...(sid && { href: `/s/${sid}` }), ...(apps.length && { apps }) }
  }
  if (state !== null && SERVING.has(state)) return { phase: Phase.Ready, message: LIVE, action: Action.OpenEditor, ...(sid && { href: `/s/${sid}` }) }
  return asleep(member)
}

export function viewOf(input) {
  const view = baseViewOf(input)
  const slowAfterMs = input.state === 'stopping' ? STOPPING_SLOW_MS : SLOW_PHASE_MS
  if (view.phase !== Phase.Opening || view.message === TRYING_AGAIN || (input.phaseMs ?? 0) <= slowAfterMs) return view
  return { phase: Phase.Slow, message: `Still ${view.message}. This is taking longer than usual.`, action: input.member ? Action.Retry : Action.None }
}

function blockedView(entry, projectId, detail = '') {
  const hrefOf = {
    [Action.ConnectGithub]: `${GITHUB_CONNECT_ENDPOINT}?next=${encodeURIComponent(`${SANDBOX_PATH}/${projectId}`)}`,
    [Action.Dashboard]: DASHBOARD_PATH,
    [Action.EnvVars]: `${ENV_PATH}/${projectId}`,
    [Action.Upgrade]: BILLING_PATH,
    [Action.BuyCredits]: BILLING_PATH
  }
  const variable = VARIABLE_NAME.test(detail) ? `Variable ${detail}` : ANONYMOUS_VARIABLE
  return { phase: Phase.Blocked, message: entry.message.replace(VARIABLE_TOKEN, variable), action: entry.action, ...(hrefOf[entry.action] && { href: hrefOf[entry.action] }) }
}

const errorIdOf = (body) => (typeof body.errorId === 'string' && ERROR_ID.test(body.errorId) ? body.errorId : undefined)
const namedOf = (value) => {
  const { id, name } = value ?? {}
  return typeof id === 'string' && typeof name === 'string' ? { id, name } : null
}
const isLimit = (value) => typeof value === 'object' && value !== null
const swapView = (rival, openName) => ({ phase: Phase.Blocked, message: `${rival.name} is running with other people in it.`, action: Action.Swap, swap: { projectId: rival.id, label: `Stop ${rival.name} and open ${openName}` } })

export function noticeOf(body, openName) {
  const paused = namedOf(body?.paused)
  return paused ? `${paused.name} was paused to open ${openName}` : null
}

export function problemOf(reply, projectId, openName = '') {
  if (reply === null) return { phase: Phase.Failed, ...TRANSIENT }
  const { status, body } = reply
  if (body.outcome === REFUSED) {
    const why = String(body.why)
    const rival = namedOf(body.rival)
    if (why === 'limit_concurrent' && rival) return swapView(rival, openName)
    const hit = blockedView(BY_REFUSAL[why] ?? unknownRefusal(why), projectId, typeof body.detail === 'string' ? body.detail : '')
    return isLimit(body.limit) ? { ...hit, limit: body.limit } : hit
  }
  const known = typeof body.error === 'string' ? BY_ERROR[body.error] : undefined
  if (known) return blockedView(known, projectId)
  if (status >= SERVER_ERROR_FROM) return { phase: Phase.Failed, ...TRANSIENT, ...(errorIdOf(body) && { errorId: errorIdOf(body) }) }
  if (status >= CLIENT_ERROR_FROM) return blockedView(UNKNOWN_CLIENT_ERROR, projectId)
  return null
}

export const backoffMs = (failures) => Math.min(BACKOFF_BASE_MS * 2 ** failures, BACKOFF_MAX_MS)
export const pollMsOf = (state) => (state && state in STAGE_MESSAGE ? BOOT_POLL_MS : STEADY_POLL_MS)
export const branchOf = (linkUrl) => (linkUrl ? (BRANCH_IN_LINK.exec(linkUrl)?.[1] ?? null) : null)

const clockOf = (ms, nowMs) => {
  const pad = (n) => String(n).padStart(2, '0')
  const date = new Date(ms)
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  const today = new Date(nowMs)
  return date.toDateString() === today.toDateString() ? time : `${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${time}`
}

export function creditsNoticeOf({ state, creditsOutUntilMs, nowMs, savedBranch = null }) {
  if (state === null || !SERVING.has(state) || creditsOutUntilMs === null || creditsOutUntilMs === undefined) return null
  const where = savedBranch ? ` Your work is on ${savedBranch}.` : ''
  if (nowMs >= creditsOutUntilMs) return `Your credits are out and your work is not saved yet, so this machine stays on. Top up to keep it, or save your work.${where}`
  return `Your credits are out. This machine stays on until ${clockOf(creditsOutUntilMs, nowMs)}, then sleeps once your work is safe. Please top up to keep working.${where}`
}

export function capNoticeOf({ state, capStopsAtMs, stoppedByCap, nowMs }) {
  if (state !== null && SERVING.has(state) && capStopsAtMs !== null && capStopsAtMs !== undefined) {
    return `Your team reached its usage limit. This machine stays on until ${clockOf(capStopsAtMs, nowMs)}, then sleeps once your work is safe. Ask a team admin to raise the limit to keep working.`
  }
  if (state === 'stopped' && stoppedByCap) return 'This machine was stopped because your team reached its usage limit. Your work was saved first. Ask a team admin to raise the limit, then open it again.'
  return null
}

export const spend = (spent, failure) => ({ ...spent, [failure]: spent[failure] + 1 })
export const failureOf = ({ problem, opening }) => (problem && !opening ? Failure.Request : Failure.Machine)
export const startsByItself = ({ state, member }) => member && STARTS_FROM.has(state)
export function nextStepOf({ view, member, retries, startedHere }) {
  const retryable = member && startedHere && view.phase === Phase.Failed && retries < AUTO_RETRIES
  return retryable ? { step: Step.Retry, waitMs: RETRY_WAIT_MS } : { step: Step.Show, waitMs: 0 }
}
export const opensOnArrival = ({ state, member }) => startsByItself({ state, member }) || (member && SERVING.has(state))
export const reopensAfterStop = ({ was, now, member }) => member && was === 'stopping' && STARTS_FROM.has(now)
export const staysAsleep = ({ state, member, reopens }) => startsByItself({ state, member }) && reopens < MAX_REOPENS

const ORDER = ['waking', 'files', 'starting', 'ready']
const ORDER_AFTER_SAVING = ['saving', ...ORDER]
const STEP_OF_STATE = { creating: 'waking', installing: 'files', starting: 'starting' }
const STEP_OF_APP = { starting: 'starting' }
export const activeStepOf = ({ state, appState }) => (state && STEP_OF_STATE[state]) || (appState && STEP_OF_APP[appState]) || 'waking'
export function stepsOfState(input) {
  const order = input.state === 'stopping' ? ORDER_AFTER_SAVING : ORDER
  const active = input.state === 'stopping' ? 0 : order.indexOf(activeStepOf(input))
  return order.map((id, index) => {
    if (input.usable || index < active) return { id, state: 'done', startedAtMs: null, usualMs: null }
    return { id, state: index === active ? 'active' : 'todo', startedAtMs: index === active ? input.sinceMs : null, usualMs: null }
  })
}

const FAILURES_BEFORE_BAR_OK = FAILURES_BEFORE_BAR
const timeOf = (ms) => {
  const d = new Date(ms)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}
const daysOf = (untilMs, nowMs) => {
  const days = Math.ceil((untilMs - nowMs) / DAY_MS)
  return `${days} day${days === 1 ? '' : 's'}`
}
const safetyOf = (summary, nowMs) => {
  if (!summary.hasCopy) return 'Your work is only on this machine.'
  return summary.copyUntilMs && summary.copyUntilMs > nowMs ? `Your work is safe with us for ${daysOf(summary.copyUntilMs, nowMs)}.` : 'Your work is safe with us for now.'
}
const refused = (reason, label = 'Try again', action = BarAction.Retry) => ({ text: (summary, nowMs) => `${reason} ${safetyOf(summary, nowMs)}`, label, action, copy: 'own' })
const CONNECT_BAR = { text: () => "GitHub isn't connected. Your work isn't saved outside this machine.", label: 'Connect GitHub', action: BarAction.Connect, copy: 'append' }
const FAILING_BAR = { text: (summary) => (summary.savedAtMs ? `Not saved since ${timeOf(summary.savedAtMs)}.` : 'Not saved yet.'), label: 'Try again', action: BarAction.Retry, copy: 'append' }
const WAITING_BAR = { text: (summary, nowMs) => `Waiting for ${summary.owner ?? 'the owner'} to approve Feega on GitHub. ${safetyOf(summary, nowMs)}`, label: 'Allow it on GitHub', action: BarAction.Allow, copy: 'own' }
const SAVED_REFUSALS = {
  [NO_WRITE]: refused("GitHub won't let Feega save this project yet.", 'Allow it on GitHub', BarAction.Allow),
  protected: refused("GitHub's branch rules block Feega's branch. Allow branches named feega/*."),
  moved: refused('The saved branch changed on GitHub, so Feega did not overwrite it.'),
  'too-big': refused('Some files are too big to save to GitHub from here. Remove them or add them to .gitignore.'),
  'files-missing': { text: () => 'Most files are gone on this machine, so Feega kept your last save. Did you remove them yourself?', label: 'Yes, save it like this', action: BarAction.Meant, copy: 'append' },
  failed: refused('GitHub did not accept the save.')
}
function barOf(summary) {
  if (summary.error === NOT_CONNECTED) return CONNECT_BAR
  if (summary.error === NO_WRITE_ASKED) return WAITING_BAR
  const hit = summary.error ? SAVED_REFUSALS[summary.error.split(':')[0]] : undefined
  if (hit) return hit
  return summary.failures >= FAILURES_BEFORE_BAR_OK ? FAILING_BAR : null
}
const agoOf = (nowMs, savedAtMs) => {
  const minutes = Math.floor((nowMs - savedAtMs) / MINUTE_MS)
  return minutes < 1 ? 'just now' : `${minutes} min ago`
}
const copySentence = (summary, nowMs) => {
  if (!summary.hasCopy) return ''
  if (!summary.copyUntilMs || summary.copyUntilMs <= nowMs) return ' A private copy is still kept.'
  return ` A private copy is kept for ${daysOf(summary.copyUntilMs, nowMs)}.`
}
export function savedViewOf(summary, ask) {
  if (!summary) return null
  const bar = barOf(summary)
  const notes = summary.notes ?? []
  let view = null
  if (bar) {
    const text = `${bar.text(summary, ask.nowMs)}${bar.copy === 'append' ? copySentence(summary, ask.nowMs) : ''}`
    view = { kind: 'bar', text, button: ask.member ? { label: bar.label, action: bar.action } : null, extra: ask.member && summary.hasCopy ? { label: 'Download the copy', action: BarAction.Download } : null }
  } else if (summary.savedAtMs) {
    view = summary.privateOnly
      ? { kind: 'saved', text: `Saved with Feega, ${agoOf(ask.nowMs, summary.savedAtMs)}`, href: null, title: PRIVATE_TITLE }
      : { kind: 'saved', text: `Saved to GitHub, ${agoOf(ask.nowMs, summary.savedAtMs)}`, href: summary.linkUrl, title: null }
  }
  return view && notes.length > 0 ? { ...view, notes } : view
}

const unique = (names) => [...new Set(names)]
const namesIn = (text) => unique(String(text).split('|').flatMap((line) => (MISSING_WORDS.test(line) ? (line.match(VARIABLE) ?? []) : [])))
const broken = (app) => app.state === 'down' || (app.answer ?? 0) >= SERVER_ERROR
function stoppingNames(app) {
  if (!broken(app)) return []
  const crashed = app.state === 'down' ? namesIn(app.reason ?? '') : []
  return unique([...crashed, ...namesIn(app.output), ...(app.state === 'down' ? app.named : [])])
}
export function keysAlertOf({ app, canAct, asked }) {
  if (!app || app.state === 'starting') return null
  const stopping = stoppingNames(app)
  const names = unique([...stopping, ...app.env])
  const unasked = names.filter((name) => !asked.includes(name))
  if (stopping.length > 0) return { kind: canAct ? Alert.Blocking : Alert.AskTeam, names, stopping, title: KEYS_TITLE, message: canAct ? KEYS_LEAD : TEAM_MESSAGE }
  if (!canAct || app.state !== 'up' || unasked.length === 0) return null
  return { kind: Alert.Notice, names: unasked, stopping, title: KEYS_TITLE, message: KEYS_LEAD }
}

export const repoOf = (input) => {
  const trimmed = String(input).trim()
  const url = trimmed.match(GITHUB_URL)
  const [repo, ref] = url ? [url[1], url[2]] : trimmed.split('@')
  return { repo, ref: ref ?? '' }
}
export const reposMatching = (repos, query) => repos.filter((r) => r.name.toLowerCase().includes(query.trim().toLowerCase()))
export const openTarget = (repo, branch, defaultBranch) => (branch && branch !== defaultBranch ? `${repo}@${branch}` : repo)
export const branchChoices = (fetched, defaultBranch) => (defaultBranch ? [defaultBranch, ...fetched.filter((name) => name !== defaultBranch)] : fetched)
export const branchesMatching = (names, query) => names.filter((name) => name.toLowerCase().includes(query.trim().toLowerCase()))
export const enterBranch = (matches, selected) => (matches.includes(selected) ? selected : matches[0])
export const byUpdate = (repos) => [...repos].sort((a, b) => Date.parse(String(b.updated ?? 0)) - Date.parse(String(a.updated ?? 0)))

export function enterEditor({ view, sid }) {
  const enters = new Set([Phase.Ready, Phase.Warning])
  return enters.has(view.phase) && sid ? `/s/${sid}` : ''
}

export async function stopMachine(project, { discard }, send = fetch) {
  const response = await send(STOP_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(discard ? { project, discard: true } : { project }) }).catch(() => null)
  if (response?.ok) return { answer: StopAnswer.Stopped }
  if (response?.status !== CONFLICT) return { answer: StopAnswer.Failed }
  const body = await response.json().catch(() => ({}))
  return { answer: StopAnswer.Unsaved, files: Number(body.files) || 0, message: String(body.message ?? '') }
}
