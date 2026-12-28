import {
  DASHBOARD_PATH,
  HOME_PATH,
  LOGIN_PATH,
  authRedirectOf,
  autoProviderOf,
  billingOutcomeOf,
  inviteErrorOf,
  inviteLandingTarget,
  inviteTokenOf,
  loginPathFor,
  redirectOf,
  isLocalCanvas
} from './webapp-nav.js'

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const bit = (v) => (v ? '1' : '0')
const row = (...cells) => cells.map(clean).join('\t') + '\t~'
const say = (rows) => { if (rows.length) globalThis.feegaSay?.('webapp', rows) }

const API_BOOTSTRAP = '/api/v1/me/bootstrap'
const API_PROJECTS = '/api/v1/projects'
const API_SETTINGS = '/api/v1/me/settings'
const API_ORG_ACTIVE = '/api/v1/orgs/active'
const API_ORGS = '/api/v1/orgs'
const API_TELEGRAM = '/api/v1/me/telegram'
const API_PUSH = '/api/v1/push/subscriptions'
const API_ACCOUNT = '/api/v1/me/account'
const API_BILLING = '/api/v1/org/billing'
const API_ACCOUNT_EXPORT = '/account/export'
const CLAUDE_CONNECT = 'https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Feega&connectorUrl=https%3A%2F%2Foh.feega.app%2Fmcp'
const MAX_AVATAR_PX = 256
const AVATAR_QUALITY = 0.9
const DONE_REDIRECT_MS = 2500
const ORG_COOKIE = 'dz-org'

const LOGIN_ERRORS = {
  invalidEmail: 'Enter a valid email address.',
  weakPassword: 'Password must be at least 6 characters.',
  invalidCredentials: 'Wrong email or password.',
  emailExists: 'An account with this email already exists. Sign in instead.',
  emailNotConfirmed: 'Confirm your email first. Open the link we sent you, or ask for a new one.',
  mailFailed: 'We could not send the email. Try again in a minute.',
  resendWait: 'A link was sent a moment ago. Wait a minute before asking again.',
  blockedDomain: 'Please use a work or personal email address.',
  captchaFailed: 'We could not verify you are human. Reload the page and try again.',
  mismatch: "Passwords don't match.",
  generic: 'Something went wrong. Please try again.',
  oauth: 'Sign-in was cancelled or the provider refused it. Try again.',
  link: 'This link is invalid or expired. Sign in again.'
}
const SIGN_ERRORS = {
  oauth: LOGIN_ERRORS.oauth,
  link: LOGIN_ERRORS.link,
  blockedDomain: LOGIN_ERRORS.blockedDomain
}
const INVITE_ERRORS = {
  invalid: 'This invite link is no longer valid. It may have been revoked. Ask the team for a new one.',
  expired: 'This invite expired. Ask the team to send a new one.',
  used: 'This invite was already used by another account. Ask the team for a new one.',
  wrong_email: 'This invite was sent to a different email. Sign in with the invited address.'
}
const CLIENT_COPY = {
  terminal: {
    title: 'Authorize CLI — Feega',
    heading: 'Authorize the Feega CLI',
    description: (email) => `The CLI will act as ${email}, with the same permissions as your account.`,
    done: 'Go back to the terminal.',
    unreachable: 'Could not reach the CLI. Make sure npx feega is running and try again. If your browser blocked it, allow "local network access" for oh.feega.app in the site settings, then try again.',
    rejected: 'The CLI refused this sign-in. Run npx feega sign-in again.'
  },
  app: {
    title: 'Sign in to Feega',
    heading: 'Sign in to Feega in your editor',
    description: (email) => `Your editor will be signed in as ${email}. Nothing else leaves your computer.`,
    done: 'You can go back to your editor.',
    unreachable: 'Your browser could not reach your editor. If your browser blocked it, allow "local network access" for oh.feega.app in the site settings, then try again. Or open it with one of the buttons below.',
    rejected: 'Your editor refused this sign-in, or it expired. Start the sign-in again from your editor.'
  },
  desktop: {
    title: 'Sign in to Feega',
    heading: 'Sign in to the Feega app',
    description: (email) => `The Feega app will be signed in as ${email}. Nothing else leaves your computer.`,
    done: 'You can go back to the Feega app.',
    unreachable: 'Your browser could not reach the Feega app. If your browser blocked it, allow "local network access" for oh.feega.app in the site settings, then try again. Or open it with the button below.',
    rejected: 'The Feega app refused this sign-in, or it expired. Start the sign-in again from the app.'
  },
  extension: {
    title: 'Sign in to Feega',
    heading: 'Sign in to the Feega site editor',
    description: (email) => `The Chrome extension will be signed in as ${email}.`,
    done: 'You can go back to the page you are editing.',
    unreachable: 'Chrome could not hand the sign-in to the extension. Start the sign-in again from the extension.',
    rejected: 'The extension refused this sign-in, or it expired. Start the sign-in again from the extension.'
  }
}
const EDITOR_SCHEMES = [
  ['vscode', 'VS Code'],
  ['cursor', 'Cursor'],
  ['windsurf', 'Windsurf'],
  ['vscodium', 'VSCodium']
]
const EXTENSION_ID = 'andreabuttarelli.feega'

const CLOUD_PRICES = {
  EUR: { monthly: { perMonth: 15, perYear: 180 }, annual: { perMonth: 12, perYear: 144 } },
  USD: { monthly: { perMonth: 15, perYear: 180 }, annual: { perMonth: 12, perYear: 144 } }
}
const SELLABLE = ['EUR', 'USD']
const PLAN_CREDITS_PER_UNIT = { eur: 100, usd: 90 }
const TOP_UP_CREDITS_PER_UNIT = { eur: 60, usd: 54 }
const TOP_UP_PRICES = [10, 20, 50]
const CREDIT_PLAN_PRICES = [20, 50, 100]
const RECOMMENDED_PRICE = 50
const CREDIT_SQUARE = 100
const MAX_PLAN_COLUMNS = 25

const store = {
  path: '/login',
  query: new URLSearchParams(),
  hash: '',
  useQuery: false,
  oauthAuto: '',
  booted: false,
  session: null,
  billing: null,
  creditPacks: [],
  creditPlans: [],
  pendingAsk: null,
  confirmedSessions: new Set(),
  projects: [],
  shell: null,
  subscribed: false,
  cliPort: '',
  cliState: '',
  cliCode: '',
  cliClient: 'terminal',
  cliApproved: false,
  exportFrom: '',
  wrapped: false
}

export {}

function readCookies() {
  const map = {}
  for (const part of document.cookie.split(/;\s*/)) {
    const at = part.indexOf('=')
    if (at > 0) map[part.slice(0, at)] = part.slice(at + 1)
  }
  return map
}

function orgHint() {
  const raw = readCookies()[ORG_COOKIE] ?? ''
  try { return decodeURIComponent(raw) } catch { return raw }
}

function rememberOrg(orgId) {
  if (!orgId) return
  document.cookie = `${ORG_COOKIE}=${encodeURIComponent(orgId)}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`
}

function withOrg(path, query = '') {
  const org = orgHint()
  if (!org) return query ? `${path}?${query}` : path
  const params = new URLSearchParams(query)
  params.set('org', org)
  const search = params.toString()
  return search ? `${path}?${search}` : path
}

function jwtPayload(token) {
  try {
    const part = String(token).split('.')[1]
    if (!part) return null
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=')
    const bin = atob(b64)
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch { return null }
}

function parseStored(raw) {
  if (!raw) return null
  let text = raw
  try { text = decodeURIComponent(raw) } catch { return null }
  if (text.startsWith('base64-')) {
    try {
      const b64 = text.slice(7).replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil((text.length - 7) / 4) * 4, '=')
      const bin = atob(b64)
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
      text = new TextDecoder().decode(bytes)
    } catch { return null }
  }
  try { return JSON.parse(text) } catch { return null }
}

function sessionFrom(value) {
  if (!value || typeof value !== 'object') return null
  const t = value.access_token ? value : (value.currentSession ?? value.session ?? value)
  if (!t || typeof t.access_token !== 'string') return null
  const payload = jwtPayload(t.access_token)
  const email = String(t.user?.email ?? payload?.email ?? '')
  return { access_token: t.access_token, refresh_token: String(t.refresh_token ?? ''), expires_at: Number(t.expires_at ?? payload?.exp ?? 0), email }
}

function findSession() {
  const cookies = readCookies()
  const groups = new Map()
  for (const [key, value] of Object.entries(cookies)) {
    const m = /^(sb-.+-auth-token)(?:\.(\d+))?$/.exec(key)
    if (!m) continue
    const base = m[1]
    const slot = m[2] ? Number(m[2]) : 0
    if (!groups.has(base)) groups.set(base, [])
    groups.get(base)[slot] = value
  }
  for (const parts of groups.values()) {
    const session = sessionFrom(parseStored(parts.join('')))
    if (session) return session
  }
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (!key || !/^sb-.*-auth-token/.test(key)) continue
      const session = sessionFrom(parseStored(localStorage.getItem(key)))
      if (session) return session
    }
  } catch { return null }
  return null
}

function sessionRow() {
  const session = findSession()
  store.session = session
  return row('session', session ? 'in' : 'out', session?.email ?? '', '', '')
}

function routeRows() {
  return [
    row('route', store.path, store.cliPort || store.query.get('cli_port') || '', store.cliState || store.query.get('cli_state') || '', store.query.get('next') || '', store.query.get('invite_token') || ''),
    sessionRow()
  ]
}

async function api(path, init = {}) {
  const session = store.session ?? findSession()
  const headers = { ...(init.headers ?? {}) }
  if (!headers.authorization && session?.access_token) headers.authorization = `Bearer ${session.access_token}`
  let res
  try {
    res = await fetch(path, { credentials: 'include', ...init, headers })
  } catch {
    return { ok: false, status: 0, network: true, body: {}, html: false }
  }
  const type = res.headers.get('content-type') ?? ''
  const html = type.includes('html')
  let body = {}
  if (type.includes('json')) {
    try { body = await res.json() } catch { body = {} }
  } else if (!html) {
    const text = await res.text().catch(() => '')
    try { body = JSON.parse(text) } catch { body = {} }
  }
  return { ok: res.ok, status: res.status, body, html, url: res.url, redirected: res.redirected }
}

async function actionPost(path, fields) {
  const form = new FormData()
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== null) form.append(key, String(value))
  }
  try {
    const res = await fetch(path, { method: 'POST', credentials: 'include', headers: { 'x-sveltekit-action': 'true' }, body: form })
    const type = res.headers.get('content-type') ?? ''
    if (!type.includes('json')) return { ok: false, html: true, status: res.status, json: null }
    const text = await res.text()
    let json = null
    try { json = JSON.parse(text) } catch { json = null }
    return { ok: res.ok, html: false, status: res.status, json, type }
  } catch {
    return { ok: false, network: true, status: 0, html: false, json: null }
  }
}

function actionData(result) {
  if (!result || !result.json) return null
  const j = result.json
  if (j.type === 'success' || j.type === 'failure') return j.data ?? {}
  if (j.data && typeof j.data === 'object') return j.data
  return j
}

function actionRedirect(result) {
  if (!result || !result.json) return ''
  const j = result.json
  if (j.type === 'redirect' && typeof j.location === 'string') return j.location
  if (typeof j.location === 'string') return j.location
  return ''
}

function queryString(params) {
  const s = params.toString()
  return s ? `?${s}` : ''
}

function parseTarget(target) {
  const url = new URL(target, location.origin)
  if (url.origin !== location.origin) return { external: url.href, path: '', query: new URLSearchParams(), hash: '' }
  return { external: '', path: url.pathname || '/', query: new URLSearchParams(url.search), hash: url.hash }
}

function writeAddress(path, query, hash, replace) {
  const href = `${path}${queryString(query)}${hash}`
  const address = store.useQuery ? `${location.pathname}?route=${encodeURIComponent(href)}` : href
  if (replace) history.replaceState({}, '', address)
  else history.pushState({}, '', address)
}

function syncTarget(parsed) {
  store.path = parsed.path
  store.query = parsed.query
  store.hash = parsed.hash
  store.cliPort = parsed.query.get('cli_port') ?? ''
  store.cliState = parsed.query.get('cli_state') ?? ''
  store.cliCode = parsed.query.get('code') ?? ''
}

function navigate(target, replace = false) {
  if (!target) return
  const raw = String(target)
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) {
    let url
    try { url = new URL(raw, location.origin) } catch { return }
    if (url.origin === location.origin) {
      target = `${url.pathname}${url.search}${url.hash}`
    } else {
      location.href = raw
      return
    }
  }
  const parsed = parseTarget(String(target).startsWith('/') ? target : `/${target}`)
  if (parsed.external) { location.href = parsed.external; return }
  syncTarget(parsed)
  writeAddress(parsed.path, parsed.query, parsed.hash, replace)
  say(routeRows())
  void dispatchScreen()
}

function titleFor(path) {
  if (path === '/login') return 'feega — Sign in'
  if (path === '/auth/reset-password') return 'Set a new password — feega'
  if (path.startsWith('/app/settings')) return 'feega'
  if (path.startsWith('/app')) return 'Projects · Feega'
  return 'Feega'
}

function routePath() {
  return store.path.length > 1 ? store.path.replace(/\/+$/, '') : store.path
}

function loginForCurrent() {
  return loginPathFor(`${store.path}${queryString(store.query)}`)
}

function redirectLogin() {
  say([row('session', 'out', '', '', '')])
  navigate(loginForCurrent(), true)
}

async function acceptInvite(token) {
  const res = await api('/api/v1/orgs/accept', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) })
  if (res.network || res.html) {
    return ''
  }
  if (res.ok && res.body?.org_id) {
    rememberOrg(String(res.body.org_id))
    store.shell = null
    return inviteLandingTarget({ accepted: true, already: Boolean(res.body.already), outcome: '' })
  }
  return inviteLandingTarget({ accepted: false, already: false, outcome: String(res.body?.error ?? 'invalid') })
}

async function dispatchScreen() {
  document.title = titleFor(store.path)
  const search = queryString(store.query)
  const authRedirect = authRedirectOf({ path: routePath(), search })
  if (authRedirect) { navigate(authRedirect, true); return }
  const signedIn = Boolean(findSession())
  const inviteToken = inviteTokenOf(search)
  const inviteError = inviteErrorOf(search)
  if (signedIn && routePath() === LOGIN_PATH && inviteToken && !inviteError) {
    const landed = await acceptInvite(inviteToken)
    if (landed) { navigate(landed, true); return }
  }
  const target = redirectOf({ path: routePath(), search, signedIn, inviteError, provider: autoProviderOf(search) })
  if (target && target !== `${store.path}${search}`) { navigate(target, true); return }
  const path = routePath()
  if (path === '/login') { await loadLoginScreen(); return }
  if (path === '/auth/reset-password') { await loadResetScreen(); return }
  if (path === '/auth/callback' || path === '/auth/confirm') { await loadAuthCallback(); return }
  if (path === '/cli/callback') { await loadCliCallback(); return }
  if (path === '/cli/device') { await loadCliDevice(); return }
  if (path === '/account/export') { store.exportFrom = 'export'; say([row('export', 'idle', '', '0')]); return }
  if (path === '/app') { await loadDashboard(); return }
  if (path === '/app/settings/profile') { await loadProfile(); return }
  if (path === '/app/settings/github') { await loadGithub(); return }
  if (path === '/app/settings/billing') { await loadBilling(); return }
}

async function loadLoginScreen() {
  const q = store.query
  const invite = inviteTokenOf(q)
  const inviteError = inviteErrorOf(q)
  const signError = q.get('error') ?? ''
  const modeParam = q.get('mode') ?? ''
  const preferSignup = q.get('next') === 'onboarding' || modeParam === 'signup' || Boolean(q.get('website')) || Boolean(q.get('start_url'))
  const mode = modeParam === 'signup' || preferSignup ? 'signup' : 'signin'
  let error = ''
  let code = ''
  if (inviteError && INVITE_ERRORS[inviteError]) { error = INVITE_ERRORS[inviteError]; code = inviteError }
  else if (signError && SIGN_ERRORS[signError]) { error = SIGN_ERRORS[signError]; code = signError }
  const cliPort = q.get('cli_port') ?? store.cliPort
  const cliState = q.get('cli_state') ?? store.cliState
  store.cliPort = cliPort
  store.cliState = cliState
  say([row('login', mode, error, code, invite, cliPort, cliState, q.get('next') ?? '', '', '')])
  const provider = autoProviderOf(q)
  if (provider && store.oauthAuto !== `${provider}:${q.toString()}`) {
    store.oauthAuto = `${provider}:${q.toString()}`
    void authOAuth({ provider, cli_port: cliPort, cli_state: cliState, next: q.get('next') ?? '', invite })
  }
}

async function loadResetScreen() {
  if (!findSession()) {
    say([row('resetout', 'This link is invalid or expired. Sign in again.', 'link')])
  }
}

async function loadAuthCallback() {
  const target = `${store.path}${queryString(store.query)}`
  say([row('authcb', 'loading', '', '')])
  let res
  try {
    res = await fetch(target, { credentials: 'include', redirect: 'follow' })
  } catch {
    say([row('authcb', 'error', 'The account server did not answer: not connected here.', '')])
    return
  }
  const finalUrl = res.url ? new URL(res.url) : null
  const type = res.headers.get('content-type') ?? ''
  if (type.includes('html') && !res.redirected && finalUrl && finalUrl.pathname === store.path) {
    say([row('authcb', 'error', 'The account server did not answer: not connected here.', '')])
    return
  }
  if (!res.ok) {
    say([row('authcb', 'error', 'This link is invalid or expired. Sign in again.', '')])
    return
  }
  if (finalUrl && finalUrl.origin !== location.origin) { location.href = finalUrl.href; return }
  const next = finalUrl ? `${finalUrl.pathname}${finalUrl.search}${finalUrl.hash}` : DASHBOARD_PATH
  say([row('authcb', 'done', '', next)])
  setTimeout(() => navigate(next, true), 50)
}

async function authSubmit(m) {
  const mode = m.mode === 'signup' ? 'signup' : m.mode === 'forgot' ? 'forgot' : 'signin'
  const action = mode === 'signup' ? 'signup' : mode === 'forgot' ? 'reset' : 'login'
  const locale = (typeof document !== 'undefined' ? navigator.language : '') || ''
  const result = await actionPost(`/login?/${action}`, {
    email: m.email,
    password: m.password,
    cli_port: m.cli_port,
    cli_state: m.cli_state,
    invite_token: m.invite,
    next: m.next,
    website: store.query.get('website') ?? '',
    locale
  })
  if (result.network || result.html) {
    say([row('authout', '0', mode, 'The account server did not answer: not connected here.', '', '0', '')])
    return
  }
  const data = actionData(result) ?? {}
  const redirect = actionRedirect(result)
  if (redirect) {
    say([row('authout', '1', mode, '', '', '0', '')])
    const parsed = parseTarget(redirect)
    if (parsed.external) { location.href = parsed.external; return }
    navigate(redirect, true)
    return
  }
  if (result.ok) {
    if (data.confirmSent || data.reset) {
      const sent = data.confirmSent ? '2' : '1'
      say([row('authout', '1', mode, '', '', sent, String(data.email ?? m.email ?? ''))])
      return
    }
    if (data.profileSaved || Object.keys(data).length > 0) {
      say([row('authout', '1', mode, '', '', '0', '')])
      return
    }
    say([row('authout', '0', mode, 'Something went wrong. Please try again.', 'generic', '0', '')])
    return
  }
  const code = String(data.errorCode ?? 'generic')
  const text = LOGIN_ERRORS[code] ?? String(data.error ?? LOGIN_ERRORS.generic)
  say([row('authout', '0', mode, text, data.errorCode ? code : '', '0', '')])
}

async function authOAuth(m) {
  const provider = String(m.provider ?? '')
  if (provider !== 'google' && provider !== 'github' && provider !== 'apple') {
    say([row('authout', '0', 'signin', LOGIN_ERRORS.generic, 'generic', '0', '')])
    return
  }
  const result = await actionPost(`/login?/${provider}`, {
    cli_port: m.cli_port,
    cli_state: m.cli_state,
    invite_token: m.invite,
    next: m.next,
    website: store.query.get('website') ?? ''
  })
  if (result.network || result.html) {
    say([row('authout', '0', 'signin', 'The account server did not answer: not connected here.', '', '0', '')])
    return
  }
  const redirect = actionRedirect(result)
  if (redirect && /^https?:/i.test(redirect)) { location.href = redirect; return }
  if (redirect) { navigate(redirect, true); return }
  const data = actionData(result) ?? {}
  say([row('authout', '0', 'signin', String(data.error ?? LOGIN_ERRORS.oauth), 'oauth', '0', '')])
}

async function authResend(m) {
  const result = await actionPost('/login?/resend', { email: m.email, locale: navigator.language || '' })
  if (result.network || result.html) {
    say([row('authout', '0', 'signup', 'The account server did not answer: not connected here.', '', '0', '')])
    return
  }
  const data = actionData(result) ?? {}
  if (result.ok && data.confirmSent) {
    say([row('authout', '1', 'signup', '', '', '2', String(data.email ?? m.email ?? ''))])
    return
  }
  const code = String(data.errorCode ?? 'generic')
  say([row('authout', '0', 'signup', LOGIN_ERRORS[code] ?? LOGIN_ERRORS.generic, data.errorCode ? code : '', '2', String(m.email ?? ''))])
}

async function resetSubmit(m) {
  const result = await actionPost(`/auth/reset-password${queryString(store.query)}`, { password: m.password, confirm: m.confirm })
  if (result.network || result.html) {
    say([row('resetout', 'The account server did not answer: not connected here.')])
    return
  }
  const redirect = actionRedirect(result)
  if (redirect) { navigate(redirect, true); return }
  const data = actionData(result) ?? {}
  if (result.ok) { navigate('/app', true); return }
  const code = String(data.errorCode ?? 'generic')
  say([row('resetout', LOGIN_ERRORS[code] ?? String(data.error ?? LOGIN_ERRORS.generic))])
}

function sessionPayload() {
  const session = store.session ?? findSession()
  if (!session) return null
  return { access_token: session.access_token, refresh_token: session.refresh_token, expires_at: session.expires_at, state: store.cliState }
}

function cliRow(fields) {
  return row('cli', fields.screen ?? '', bit(fields.signed), fields.email ?? '', fields.client ?? 'terminal', fields.title ?? '', fields.heading ?? '', fields.desc ?? '', fields.done ?? '', fields.unreachable ?? '', fields.rejected ?? '', bit(fields.handoff), fields.status ?? 'ready', fields.code ?? '', bit(fields.approved), fields.error ?? '', bit(fields.busy))
}

function clientOf(state) {
  if (state.startsWith('ext.')) return 'extension'
  if (state.startsWith('desktop.')) return 'desktop'
  if (state.startsWith('app.')) return 'app'
  return 'terminal'
}

async function loadCliCallback() {
  const port = store.cliPort || store.query.get('cli_port') || ''
  const state = store.cliState || store.query.get('cli_state') || ''
  if (!port || !state) { navigate(HOME_PATH, true); return }
  const session = store.session = findSession()
  if (!session) {
    const query = new URLSearchParams({ cli_port: port, cli_state: state })
    const provider = store.query.get('provider') ?? ''
    if (provider) query.set('provider', provider)
    navigate(`${LOGIN_PATH}?${query}`, true)
    return
  }
  const client = clientOf(state)
  store.cliClient = client
  const copy = CLIENT_COPY[client]
  const email = session?.email ?? ''
  say([cliRow({
    screen: 'callback', signed: Boolean(session), email, client,
    title: copy.title, heading: copy.heading,
    desc: copy.description(email), done: copy.done,
    unreachable: copy.unreachable, rejected: copy.rejected,
    handoff: false, status: 'ready', code: '', approved: false, error: '', busy: false
  })])
}

async function loadCliDevice() {
  const code = store.query.get('code') ?? store.cliCode ?? ''
  const session = store.session = findSession()
  if (!session) {
    navigate(loginPathFor(`/cli/device${code ? `?code=${code}` : ''}`), true)
    return
  }
  const email = session.email ?? ''
  store.cliCode = code
  store.cliApproved = false
  say([cliRow({
    screen: 'device', signed: Boolean(session), email, client: 'terminal',
    title: 'Sign in with a code — Feega', heading: 'Sign in your terminal', desc: '', done: '', unreachable: '', rejected: '',
    handoff: false, status: 'ready', code, approved: false, error: '', busy: false
  })])
}

async function cliApprove(m) {
  const session = store.session = findSession()
  if (!session) { await loadCliDevice(); return }
  const code = String(m.code ?? store.cliCode ?? '')
  say([cliRow({ screen: 'device', signed: true, email: session.email, client: 'terminal', code, approved: false, error: '', busy: true })])
  const result = await actionPost('/cli/device?/approve', { user_code: code })
  if (result.network || result.html) {
    say([cliRow({ screen: 'device', signed: true, email: session.email, client: 'terminal', code, approved: false, error: 'The account server did not answer: not connected here.', busy: false })])
    return
  }
  const redirect = actionRedirect(result)
  if (redirect) { navigate(redirect, true); return }
  const data = actionData(result) ?? {}
  if (result.ok && data.approved) {
    store.cliApproved = true
    say([cliRow({ screen: 'device', signed: true, email: session.email, client: 'terminal', code, approved: true, error: '', busy: false })])
    return
  }
  say([cliRow({ screen: 'device', signed: true, email: session.email, client: 'terminal', code, approved: false, error: String(data.error ?? 'That code does not match a waiting terminal. Check it and try again.'), busy: false })])
}

async function postSession(port, session) {
  const hosts = ['127.0.0.1', 'localhost']
  if (!port || !/^\d{1,5}$/.test(port)) return 'unreachable'
  for (const host of hosts) {
    try {
      const res = await fetch(`http://${host}:${port}/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(session),
        targetAddressSpace: 'loopback'
      })
      return res.ok ? 'sent' : 'rejected'
    } catch { continue }
  }
  return 'unreachable'
}

async function cliAuthorize() {
  const session = store.session = findSession()
  const state = store.cliState || store.query.get('cli_state') || ''
  const client = clientOf(state)
  const copy = CLIENT_COPY[client]
  const email = session?.email ?? ''
  if (!session) { await loadCliCallback(); return }
  const payload = sessionFrom({ access_token: session.access_token, refresh_token: session.refresh_token, expires_at: session.expires_at, state })
  say([cliRow({ screen: 'callback', signed: true, email, client, title: copy.title, heading: copy.heading, desc: copy.description(email), done: copy.done, unreachable: copy.unreachable, rejected: copy.rejected, handoff: false, status: 'sending', code: '', approved: false, error: '', busy: true })])
  const port = store.cliPort || store.query.get('cli_port') || ''
  const outcome = await postSession(port, { ...payload, state })
  const status = outcome === 'sent' ? 'done' : outcome === 'rejected' ? 'rejected' : 'unreachable'
  say([cliRow({ screen: 'callback', signed: true, email, client, title: copy.title, heading: copy.heading, desc: copy.description(email), done: copy.done, unreachable: copy.unreachable, rejected: copy.rejected, handoff: false, status, code: '', approved: false, error: '', busy: false })])
  if (status === 'done') {
    setTimeout(() => { if (store.path === '/cli/callback') navigate(HOME_PATH, true) }, DONE_REDIRECT_MS)
  }
}

function cliLinkOf(client) {
  const session = store.session ?? findSession()
  if (!session) return ''
  const params = new URLSearchParams({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: String(session.expires_at ?? 0),
    state: store.cliState || store.query.get('cli_state') || ''
  })
  if (client === 'desktop') return `feega://signin?${params}`
  const scheme = EDITOR_SCHEMES.find(([key]) => key === client)
  if (!scheme) return ''
  return `${scheme[0]}://${EXTENSION_ID}/signin?${params}`
}

async function dashRows(session) {
  if (!session) {
    return [row('dash', 'signedout', '', '', '', '', '', '', '', '', '0', '0', '0')]
  }
  const res = await api(withOrg(API_BOOTSTRAP))
  if (res.status === 401 || ['missing_bearer', 'invalid_token'].includes(res.body?.error)) {
    return [row('dash', 'signedout', '', '', '', '', '', '', '', '', '0', '0', '0')]
  }
  if (!res.ok || res.html || !res.body?.data?.shell) {
    const msg = res.network || res.html ? 'The account server did not answer: not connected here.' : String(res.body?.error ?? 'Could not load your projects.')
    return [row('dash', 'error', msg, '', '', '', '', '', '', '', '0', '0', '0')]
  }
  const shell = res.body.data.shell
  const user = res.body.data.user ?? {}
  if (shell.org?.id) rememberOrg(shell.org.id)
  store.shell = shell
  const orgQuery = new URLSearchParams({ org: shell.org?.id ?? '' }).toString()
  const [projectsRes, billingRes] = await Promise.all([
    api(API_PROJECTS),
    api(`${API_SETTINGS}/billing?${orgQuery}`)
  ])
  const subscribed = Boolean(billingRes.ok && billingRes.body?.data?.plan === 'cloud')
  store.subscribed = subscribed
  let entries = []
  if (projectsRes.ok && Array.isArray(projectsRes.body?.projects)) entries = projectsRes.body.projects
  else entries = (shell.projects ?? []).map((p) => ({ id: p.id, name: p.name, repo: null, branch: null, presence: [], links: { live: 0, viewers: 0 }, liveLinkId: null, sandbox: null, lastEditedAt: null, lastEditedBy: null, lastOpenedAt: new Date().toISOString() }))
  store.projects = entries
  const rows = [row('dash', 'ready', '', shell.profile?.name ?? '', shell.profile?.email ?? user.email ?? '', shell.profile?.avatarUrl ?? '', shell.org?.id ?? '', shell.org?.name ?? '', shell.org?.slug ?? '', shell.org?.role ?? '', String(shell.creditBalance ?? 0), bit(subscribed), '0')]
  for (const w of shell.workspaces ?? []) rows.push(row('workspace', w.id, w.name, bit(w.id === shell.org?.id)))
  for (const p of entries) {
    const presenceLine = presenceTextOf(p)
    const lit = isLitOf(p)
    const repo = p.repo ?? ''
    const branch = p.branch ?? ''
    const openUrl = repo ? `/app/p/${repo.replace('/', '--')}${branch ? `?ref=${encodeURIComponent(branch)}` : ''}` : ''
    const desktopUrl = repo ? `feega://open?${new URLSearchParams({ repo, ...(branch ? { branch } : {}) })}` : 'feega://open'
    const ready = p.carryReadyAt ? (subscribed ? 'Your work is ready here' : 'Go Pro to open it') : ''
    rows.push(row('project', p.id, p.name, repo, branch, presenceLine, bit(lit), p.liveLinkId ?? '', ready, '', openUrl, desktopUrl, `/app/env/${p.id}`, bit(!repo)))
  }
  return rows
}

function isLitOf(p) {
  if (Array.isArray(p.presence) && p.presence.length > 0) return true
  return p.sandbox === 'running' || p.sandbox === 'warning'
}

function agoOf(iso) {
  if (!iso) return ''
  const elapsed = Date.now() - new Date(iso).getTime()
  const day = 86400000
  const hour = 3600000
  const minute = 60000
  if (elapsed >= day) return `${Math.floor(elapsed / day)}d ago`
  if (elapsed >= hour) return `${Math.floor(elapsed / hour)}h ago`
  if (elapsed >= minute) return `${Math.floor(elapsed / minute)}m ago`
  return 'just now'
}

function presenceTextOf(p) {
  const active = Array.isArray(p.presence) ? p.presence[0] : null
  if (active) return `${active.name ?? ''} · working now`
  if (p.sandbox === 'running' || p.sandbox === 'warning') return `Online · ${p.links?.viewers ?? 0} watching`
  if (p.sandbox === 'creating' || p.sandbox === 'installing' || p.sandbox === 'starting') return 'Getting ready'
  if (p.sandbox === 'stopping' || p.sandbox === 'stopped') return 'Paused'
  if (!p.lastEditedAt) return 'Not edited yet'
  const who = p.lastEditedBy?.name ?? ''
  const ago = agoOf(p.lastEditedAt)
  return who ? `edited ${ago} by ${who}` : `edited ${ago}`
}

async function ensureShell() {
  const session = findSession()
  if (!session) return
  if (store.shell && store.shell.org?.id && store.shell.org.id === orgHint()) return
  const res = await api(withOrg(API_BOOTSTRAP))
  if (!res.ok || res.html || !res.body?.data?.shell) return
  const shell = res.body.data.shell
  const user = res.body.data.user ?? {}
  if (shell.org?.id) rememberOrg(shell.org.id)
  store.shell = shell
  const rows = [row('dash', 'ready', '', shell.profile?.name ?? '', shell.profile?.email ?? user.email ?? '', shell.profile?.avatarUrl ?? '', shell.org?.id ?? '', shell.org?.name ?? '', shell.org?.slug ?? '', shell.org?.role ?? '', String(shell.creditBalance ?? 0), bit(store.subscribed), '0')]
  for (const w of shell.workspaces ?? []) rows.push(row('workspace', w.id, w.name, bit(w.id === shell.org?.id)))
  say(rows)
}

async function loadDashboard() {
  const session = store.session = findSession()
  if (!session) { redirectLogin(); return }
  say([row('dash', 'loading', '', '', '', '', '', '', '', '', '0', '0', '0')])
  const rows = await dashRows(session)
  if (rows[0].startsWith('dash\tsignedout')) { redirectLogin(); return }
  say(rows)
  if (rows[0].startsWith('dash\tready')) say([sessionRow()])
}

async function switchWorkspace(orgId) {
  const res = await api(withOrg(API_ORG_ACTIVE), { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ org_id: orgId }) })
  if (!res.ok || res.html) {
    const msg = res.network || res.html ? 'The account server did not answer: not connected here.' : String(res.body?.error ?? 'Could not switch team.')
    say([row('dashnotice', msg, '')])
    return
  }
  rememberOrg(orgId)
  store.shell = null
  if (routePath() === DASHBOARD_PATH) {
    await loadDashboard()
    return
  }
  await ensureShell()
  await dispatchScreen()
}

async function createTeam(name) {
  const res = await api(withOrg(API_ORGS), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) })
  if (!res.ok || res.html || !res.body?.org_id) {
    const code = String(res.body?.error ?? '')
    const msg = res.network || res.html ? 'The account server did not answer: not connected here.' : String(res.body?.message ?? (code === 'invalid' || code === 'invalidName' ? 'Give the team a name of up to 80 characters.' : code === 'free_org_limit_reached' || code === 'free' || code === 'freeLimit' ? 'You already have 2 free teams. Upgrade one of them in billing to create another.' : 'Could not create the team. Try again in a moment.'))
    say([row('dashnotice', msg, 'team')])
    return
  }
  const switched = await api(withOrg(API_ORG_ACTIVE), { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ org_id: res.body.org_id }) })
  if (!switched.ok) {
    say([row('dashnotice', 'Could not create the team. Try again in a moment.', 'team')])
    return
  }
  rememberOrg(String(res.body.org_id))
  store.shell = null
  say([row('teamcreated')])
  if (routePath() === DASHBOARD_PATH) {
    await loadDashboard()
    return
  }
  navigate(DASHBOARD_PATH, false)
}

async function projectAction(id, act) {
  const p = store.projects.find((x) => x.id === id)
  if (!p) return
  if (act === 'desktop') {
    const repo = p.repo ?? ''
    const branch = p.branch ?? ''
    const url = repo ? `feega://open?${new URLSearchParams({ repo, ...(branch ? { branch } : {}) })}` : 'feega://open'
    location.href = url
    return
  }
  if (act === 'env') { navigate(`/app/env/${id}`); return }
  if (act === 'copy') {
    const link = p.liveLinkId ? `${location.origin}/s/${p.liveLinkId}` : ''
    if (!link) return
    try { await navigator.clipboard.writeText(link) } catch { return }
    say([row('dashnotice', 'Link copied.', '')])
  }
}

function appRow(data, notice = '', tone = 0) {
  return row('profile', 'ready', '', data.firstName ?? '', data.lastName ?? '', data.email ?? '', data.avatarUrl ?? '', bit(Boolean(data.hasCustomAvatar)), notice, String(tone))
}

async function loadProfile(notice = '', tone = 0) {
  const session = store.session = findSession()
  if (!session) { redirectLogin(); return }
  if (!notice) say([row('profile', 'loading', '', '', '', '', '', '0', '', '0')])
  await ensureShell()
  const res = await api(withOrg(`${API_SETTINGS}/profile`))
  if (res.status === 401 || ['missing_bearer', 'invalid_token'].includes(res.body?.error)) { redirectLogin(); return }
  if (!res.ok || res.html || !res.body?.data) {
    const msg = res.network || res.html ? 'The account server did not answer: not connected here.' : String(res.body?.error ?? 'Could not load your profile.')
    say([row('profile', 'error', msg, '', '', '', '', '0', '', '0')])
    return
  }
  const data = res.body.data
  const rows = [appRow(data, notice, tone)]
  for (const app of data.connectedApps ?? []) {
    const since = app.since ? new Date(app.since * 1000).toLocaleDateString() : ''
    rows.push(row('app', app.clientId, app.name, since))
  }
  say(rows)
  void loadTelegram()
  void loadPush()
}

function profileNotice(text, tone) {
  say([row('profilenotice', text, String(tone))])
}

async function profileSave(m) {
  const form = new FormData()
  form.append('firstName', String(m.first ?? ''))
  form.append('lastName', String(m.last ?? ''))
  const res = await api(withOrg(`${API_SETTINGS}/profile?action=updateProfile`), { method: 'POST', body: form })
  if (!res.ok || res.html) {
    profileNotice(res.network || res.html ? 'The account server did not answer: not connected here.' : 'Could not save your profile. Try again.', 2)
    return
  }
  if (res.body?.data?.profileSaved) { await loadProfile('Profile saved.', 1); return }
  profileNotice('Could not save your profile. Try again.', 2)
}

async function squareAvatar(file) {
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const x = Math.floor((bitmap.width - side) / 2)
  const y = Math.floor((bitmap.height - side) / 2)
  const canvas = document.createElement('canvas')
  canvas.width = MAX_AVATAR_PX
  canvas.height = MAX_AVATAR_PX
  canvas.getContext('2d')?.drawImage(bitmap, x, y, side, side, 0, 0, MAX_AVATAR_PX, MAX_AVATAR_PX)
  bitmap.close()
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('encode'))), 'image/webp', AVATAR_QUALITY))
}

function pickAvatar() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/png,image/jpeg,image/webp'
  input.style.display = 'none'
  document.body.appendChild(input)
  input.onchange = async () => {
    const file = input.files?.[0]
    input.remove()
    if (!file) { profileNotice('', 0); return }
    let blob
    try { blob = await squareAvatar(file) } catch { profileNotice('Use a PNG, JPG or WebP image.', 2); return }
    const form = new FormData()
    form.append('avatar', blob, 'avatar.webp')
    const res = await api(withOrg(`${API_SETTINGS}/profile?action=uploadProfileAvatar`), { method: 'POST', body: form })
    if (!res.ok || res.html) {
      const error = res.body?.error ?? ''
      const text = res.network || res.html ? 'The account server did not answer: not connected here.' : error === 'too_large' ? 'Photo too large (max 512 KB).' : error === 'not_image' || error === 'no_file' ? 'Use a PNG, JPG or WebP image.' : 'Could not upload the photo.'
      profileNotice(text, 2)
      return
    }
    if (res.body?.data?.avatarUploaded) { await loadProfile('Profile photo updated.', 1); return }
    profileNotice('Could not upload the photo.', 2)
  }
  input.click()
}

async function profileRemoveAvatar() {
  const res = await api(withOrg(`${API_SETTINGS}/profile?action=removeProfileAvatar`), { method: 'POST', body: new FormData() })
  if (!res.ok || res.html) { profileNotice(res.network || res.html ? 'The account server did not answer: not connected here.' : 'Could not remove the photo.', 2); return }
  if (res.body?.data?.avatarRemoved) { await loadProfile('Profile photo removed.', 1); return }
  profileNotice('Could not remove the photo.', 2)
}

async function profileRevokeApp(id) {
  const form = new FormData()
  form.append('clientId', id)
  const res = await api(withOrg(`${API_SETTINGS}/profile?action=revokeApp`), { method: 'POST', body: form })
  if (!res.ok || res.html) { profileNotice(res.network || res.html ? 'The account server did not answer: not connected here.' : 'Could not disconnect the app.', 2); return }
  if (res.body?.data?.appRevoked) { await loadProfile('App disconnected.', 1); return }
  profileNotice('Could not disconnect the app.', 2)
}

async function loadTelegram() {
  const res = await api(API_TELEGRAM)
  if (!res.ok || res.html || typeof res.body?.connected !== 'boolean') {
    say([row('telegram', 'hidden', '0', '0', '')])
    return
  }
  say([row('telegram', 'ready', bit(res.body.connected), bit(res.body.configured), '')])
}

async function telegramConnect() {
  const res = await api(API_TELEGRAM, { method: 'POST' })
  if (!res.ok || res.html || !res.body?.url) {
    say([row('telegram', 'ready', '0', '1', '')])
    return
  }
  say([row('telegram', 'ready', '0', '1', res.body.url)])
}

async function telegramDisconnect() {
  const res = await api(API_TELEGRAM, { method: 'DELETE' })
  say([row('telegram', 'ready', res.ok ? '0' : '1', '1', '')])
}

function pushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

function b64Bytes(text) {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=')
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0))
}

async function pushStateOf() {
  if (!pushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    if (!reg) return 'unconfigured'
    const sub = await reg.pushManager.getSubscription()
    return sub ? 'on' : 'off'
  } catch { return 'unconfigured' }
}

async function loadPush() {
  const state = await pushStateOf()
  say([row('push', state)])
}

async function pushToggle() {
  if (!pushSupported()) { say([row('push', 'unsupported')]); return }
  const current = await pushStateOf()
  if (current !== 'on' && current !== 'off') { say([row('push', current)]); return }
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    if (!reg) { say([row('push', 'unconfigured')]); return }
    if (current === 'on') {
      const sub = await reg.pushManager.getSubscription()
      if (sub) {
        await api(API_PUSH, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) })
        await sub.unsubscribe()
      }
      say([row('push', 'off')])
      return
    }
    const keyRes = await api(API_PUSH)
    const key = keyRes.ok && !keyRes.html ? keyRes.body?.publicKey : null
    if (!key) { say([row('push', 'unconfigured')]); return }
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') { say([row('push', 'denied')]); return }
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64Bytes(key) })
    const saved = await api(API_PUSH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sub.toJSON()) })
    say([row('push', saved.ok ? 'on' : 'off')])
  } catch { say([row('push', await pushStateOf())]) }
}

async function deleteAccount(confirm) {
  const res = await api(API_ACCOUNT, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ confirm }) })
  if (res.ok && !res.html) {
    say([row('session', 'out', '', '', '')])
    navigate(LOGIN_PATH, true)
    return
  }
  const error = res.network || res.html ? 'The account server did not answer: not connected here.' : res.status === 401 ? 'Sign in first.' : res.body?.error === 'reauth' ? 'For safety, sign in again (within the last 15 minutes) and retry.' : res.body?.error === 'transfer' ? 'You are the only owner of a workspace with other members. Make someone else owner, or remove the members, first.' : 'Type DELETE or your email exactly.'
  say([row('deleteerr', error)])
}

async function exportDownload() {
  if (!store.session) store.session = findSession()
  const res = await fetch(API_ACCOUNT_EXPORT, { credentials: 'include' })
  const type = res.headers.get('content-type') ?? ''
  if (res.status === 401) {
    const msg = 'Sign in to download your data.'
    if (store.exportFrom === 'profile') profileNotice(msg, 2)
    else say([row('export', 'error', msg, '0')])
    return
  }
  if (!res.ok || type.includes('html')) {
    const msg = type.includes('html') ? 'The account server did not answer: not connected here.' : 'Could not prepare your file. Try again.'
    if (store.exportFrom === 'profile') profileNotice(msg, 2)
    else say([row('export', 'error', msg, '0')])
    return
  }
  const text = await res.text()
  try {
    const blob = new Blob([text], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'feega-my-data.json'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch {
    if (store.exportFrom === 'profile') profileNotice('Could not prepare your file. Try again.', 2)
    else say([row('export', 'error', 'Could not prepare your file. Try again.', '0')])
    return
  }
  if (store.exportFrom === 'profile') profileNotice('Download ready. Check your downloads.', 1)
  else say([row('export', 'done', '', '1')])
}

function formatAmount(amount, currency) {
  const whole = Number.isInteger(amount)
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: String(currency || 'EUR').toUpperCase(), minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(amount)
  } catch { return String(amount) }
}

function formatDay(iso) {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}

function formatTime(iso) {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return `${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' })} UTC`
}

function formatCredits(units) {
  if (units > 0 && units < 1) return '<1'
  return Math.round(units).toLocaleString('en-US')
}

function creditsOf(plan, currency) {
  const key = String(currency || 'eur').toLowerCase()
  return Number(plan?.creditsIn?.[key] ?? plan?.credits ?? 0)
}

function squaresOf(planCredits, left, ai, machines) {
  const total = Math.ceil(planCredits / CREDIT_SQUARE)
  const lit = Math.min(Math.max(left, 0), planCredits) / CREDIT_SQUARE
  const used = total - lit
  const whole = Math.floor(used)
  const half = used - whole
  const aiSquares = ai + machines > 0 ? Math.round((whole * ai) / (ai + machines)) : 0
  const out = []
  for (let i = 0; i < total; i += 1) {
    if (i < whole) out.push({ kind: ai + machines > 0 ? (i < aiSquares ? 1 : 2) : 0, pct: 0 })
    else if (i === whole && half > 0) out.push({ kind: 4, pct: Number(half.toFixed(2)) })
    else out.push({ kind: 3, pct: 0 })
  }
  return out
}

function cloudPriceOf(currency, interval) {
  const table = CLOUD_PRICES[String(currency || 'EUR').toUpperCase()] ?? CLOUD_PRICES.EUR
  return table[interval] ?? table.monthly
}

function seatsTextOf(data, currency) {
  const paid = data.plan === 'cloud' ? Number(data.seatsPaid ?? 0) : 0
  const editors = Number(data.editors ?? 0)
  const price = formatAmount(cloudPriceOf(currency, 'monthly').perMonth, currency)
  if (paid <= 0) return `Free. Pro is ${price} per editor a month`
  if (paid === editors) return `${paid} seats paid, all in use`
  if (paid > editors) return `${paid} seats paid, ${editors} in use`
  return `${paid} seats paid, ${editors - paid} more can only read`
}

function billingStatus(data, sub) {
  const state = sub?.entitlements?.state ?? null
  const endsAt = sub?.entitlements?.endsAt ?? data.endsAt ?? null
  const isEnding = Boolean(sub?.entitlements?.endsAt) && state !== 'canceled'
  const key = state ? (isEnding ? 'statusEnding' : ({ free: 'statusActive', trial: 'statusTrial', active: 'statusActive', past_due: 'statusPastDue', locked: 'statusLocked', canceled: 'statusCanceled' }[state] ?? 'statusActive')) : data.pastDue ? 'statusPastDue' : data.endsAt ? 'statusEnding' : 'statusActive'
  const words = { statusActive: 'active', statusPastDue: 'payment failed', statusEnding: 'ending', statusTrial: 'trial', statusLocked: 'locked', statusCanceled: 'canceled' }
  const days = sub?.entitlements?.trialDaysLeft
  const trial = days != null ? `${days} day${days === 1 ? '' : 's'} left` : ''
  const badge = ['current plan', words[key] ?? 'active', trial].filter(Boolean).join(' · ')
  const warnStates = ['past_due', 'locked', 'canceled']
  const warn = (state !== null && (warnStates.includes(state) || Boolean(sub?.entitlements?.endsAt))) || Boolean(endsAt) || Boolean(data.pastDue)
  return { badge, warn, key, endsAt }
}

function bandLabel(line, currency, interval) {
  const range = line.last === null ? `${line.first}+` : line.last === line.first ? `${line.first}` : `${line.first}–${line.last}`
  const unit = interval === 'annual' ? 'year' : 'month'
  const each = line.perEditor === 0 ? 'free' : `${line.count} × ${formatAmount(line.perEditor, currency)} / ${unit}`
  return `editors ${range} · ${each}`
}

function billingRows(data, opts = {}) {
  const currency = data.currency ?? 'EUR'
  const currencies = Array.isArray(data.currencies) && data.currencies.length ? data.currencies : [currency]
  const interval = data.interval ?? ''
  const sub = data.subscription ?? null
  const canManage = Boolean(data.canManage)
  const pastDue = Boolean(data.pastDue)
  const subState = sub?.entitlements?.state ?? ''
  const status = billingStatus(data, sub)
  const endsLabel = formatDay(status.endsAt) ?? ''
  const renewLabel = formatDay(data.renewsAt) ?? ''
  const rows = [row('billing', 'ready', '', data.plan ?? 'free', bit(canManage), data.editors ?? 0, data.seatsPaid ?? 0, currency, currencies.join(','), interval, bit(pastDue), opts.outcome ?? '', '', bit(Boolean(opts.confirming)), bit(Boolean(data.credits)), bit(Boolean(data.canSwitch)), status.badge, bit(status.warn), renewLabel, endsLabel, `Billed in ${currency}.`, bit(!canManage && !data.credits), bit(Boolean(data.credits?.plansOpen)), formatTime(data.machinesStopAt) ?? '', seatsTextOf(data, currency))]
  for (const cur of currencies) {
    for (const int of ['monthly', 'annual']) {
      const price = cloudPriceOf(cur, int)
      rows.push(row('billprice', cur, int, formatAmount(price.perMonth, cur), formatAmount(price.perYear, cur)))
    }
  }
  if (sub) {
    const ent = sub.entitlements ?? {}
    const trial = ent.trialDaysLeft != null ? `${ent.trialDaysLeft} day${ent.trialDaysLeft === 1 ? '' : 's'} left` : ''
    const next = sub.renewsAt && !ent.endsAt ? formatDay(sub.renewsAt) ?? 'none scheduled' : 'none scheduled'
    const pending = sub.pendingInterval ? `${sub.pendingInterval} · ${formatDay(sub.renewsAt) ?? ''}` : ''
    rows.push(row('sub', '1', subState, trial, formatDay(ent.graceEndsAt) ?? '', formatDay(ent.endsAt ?? data.endsAt) ?? '', next, sub.editorsBilled ?? 0, sub.currency ?? '', sub.interval ?? '', pending))
    for (const line of sub.bands ?? []) {
      rows.push(row('band', bandLabel(line, sub.currency ?? currency, sub.interval ?? interval), formatAmount(line.subtotal, sub.currency ?? currency)))
    }
    for (const ed of sub.editors ?? []) {
      rows.push(row('editor', ed.name || ed.email, ed.role))
    }
  } else {
    rows.push(row('sub', '0', '', '', '', '', '', '0', '', '', ''))
  }
  const cr = data.credits
  if (cr) {
    const ccur = cr.currency ?? 'eur'
    const money = (n) => formatAmount(Math.round(n * 100) / 100, ccur)
    const planView = cr.plan ?? null
    const curPlan = planView?.plan ?? null
    const planCredits = curPlan ? creditsOf(curPlan, ccur) : 0
    const ending = planView?.state === 'ending'
    const crPastDue = planView?.state === 'past_due'
    const almostOut = Boolean(curPlan) && cr.monthly < planCredits * 0.1
    const out = Boolean(curPlan) && cr.monthly + cr.extra <= 0
    const squares = curPlan ? squaresOf(planCredits, cr.monthly, cr.aiUsed ?? 0, cr.machineUsed ?? 0) : []
    const cols = Math.min(MAX_PLAN_COLUMNS, Math.ceil(squares.length / 2)) || 20
    rows.push(row('credit',
      bit(Boolean(curPlan)), formatCredits(cr.monthly), formatCredits(cr.extra), formatCredits(cr.aiUsed ?? 0), formatCredits(cr.machineUsed ?? 0),
      formatCredits(cr.balance), formatCredits(planCredits), formatDay(planView?.renewsAt ?? cr.monthlyEndsAt) ?? '',
      formatDay(planView?.endsAt ?? cr.monthlyEndsAt) ?? '', bit(ending), bit(crPastDue), bit(almostOut), bit(out),
      formatTime(data.machinesStopAt) ?? '', data.access ?? 'full', bit(!canManage), curPlan?.id ?? '',
      curPlan ? money(curPlan.price) : '', planView?.state ?? '', formatDay(planView?.endsAt ?? null) ?? '',
      formatDay(planView?.renewsAt ?? null) ?? '', cols,
      `Left ${formatCredits(cr.monthly)}`, `AI ${formatCredits(cr.aiUsed ?? 0)}`, `Machines ${formatCredits(cr.machineUsed ?? 0)}`))
    for (const pack of cr.packs ?? []) {
      rows.push(row('cpack', formatCredits(pack.credits), money(pack.price)))
    }
    for (const option of cr.plans ?? []) {
      const oc = creditsOf(option, ccur)
      rows.push(row('cplan', option.id, money(option.price), `${formatCredits(oc)} credits`, bit(option.price === RECOMMENDED_PRICE), bit(Boolean(curPlan && curPlan.id === option.id)), Math.round(oc / CREDIT_SQUARE)))
    }
    for (const sq of squares) rows.push(row('square', String(sq.kind), String(sq.pct)))
  }
  return rows
}

function billingErrorCode(body) {
  const code = String(body?.error ?? '')
  if (code === 'not_org_owner') return 'not_owner'
  if (code === 'subscriptions_not_configured') return 'not_configured'
  if (code === 'already_subscribed') return 'already_subscribed'
  if (code === 'no_customer') return 'no_customer'
  if (code === 'stripe_unavailable' || code === 'unavailable') return 'unavailable'
  if (code === 'currency_changed') return 'currency_changed'
  if (code === 'payment_failed') return 'payment_failed'
  if (code === 'purchases_not_ready') return 'not_configured'
  return code || 'unavailable'
}

async function loadBilling(quiet = false) {
  const session = store.session = findSession()
  if (!session) { redirectLogin(); return }
  if (!quiet) say([row('billing', 'loading', '', 'free', '0', '0', '0', 'EUR', 'EUR', '', '0', '', '', '0', '0', '0', '', '0', '', '', '', '0', '0', '', '')])
  await ensureShell()
  const res = await api(withOrg(`${API_SETTINGS}/billing`))
  if (res.status === 401 || ['missing_bearer', 'invalid_token'].includes(res.body?.error)) { redirectLogin(); return }
  if (!res.ok || res.html || !res.body?.data) {
    const msg = res.network || res.html ? 'The account server did not answer: not connected here.' : String(res.body?.error ?? 'Could not load billing.')
    say([row('billing', 'error', msg, 'free', '0', '0', '0', 'EUR', 'EUR', '', '0', '', '', '0', '0', '0', '', '0', '', '', '', '1', '0', '', '')])
    return
  }
  let data = res.body.data
  store.billing = data
  const { outcome, sessionId } = billingOutcomeOf(store.query)
  if (sessionId && !store.confirmedSessions.has(sessionId)) {
    store.confirmedSessions.add(sessionId)
    say(billingRows(data, { outcome, confirming: true }))
    await api(withOrg(`${API_BILLING}/checkout/verify`), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ session_id: sessionId }) })
    const fresh = await api(withOrg(`${API_SETTINGS}/billing`))
    if (fresh.ok && !fresh.html && fresh.body?.data) { data = fresh.body.data; store.billing = data }
    say(billingRows(data, { outcome, confirming: false }))
    return
  }
  store.creditPacks = data.credits?.packs ?? []
  store.creditPlans = data.credits?.plans ?? []
  say(billingRows(data, { outcome, confirming: false }))
}

async function billingPortal() {
  const res = await api(withOrg(`${API_BILLING}/portal`), { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
  if (res.network || res.html) { say([row('billfail', 'unavailable')]); return }
  if (res.ok && typeof res.body?.url === 'string') { location.href = res.body.url; return }
  say([row('billfail', billingErrorCode(res.body))])
}

async function billingCheckout(m) {
  const currency = String(m.currency || store.billing?.currency || 'EUR')
  const interval = String(m.interval || 'annual')
  const res = await api(withOrg(`${API_BILLING}/checkout`), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ interval, currency }) })
  if (res.network || res.html) { say([row('billfail', 'unavailable')]); return }
  if (res.ok && typeof res.body?.url === 'string') {
    if (res.body.currency && String(res.body.currency).toUpperCase() !== currency.toUpperCase()) {
      await loadBilling(true)
      say([row('billfail', 'currency_changed')])
      return
    }
    location.href = res.body.url
    return
  }
  say([row('billfail', billingErrorCode(res.body))])
}

async function billingPreview(m) {
  const change = String(m.change ?? '')
  const interval = m.interval ? String(m.interval) : undefined
  const payload = interval ? { change, interval } : { change }
  const res = await api(withOrg(`${API_BILLING}/subscription/preview`), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
  if (res.network || res.html) { say([row('billask', '0', '', '', '', '', '', '')]); say([row('billfail', 'unavailable')]); return }
  if (!res.ok || !res.body?.preview) {
    say([row('billask', '0', '', '', '', '', '', '')])
    say([row('billfail', billingErrorCode(res.body))])
    return
  }
  const p = res.body.preview
  store.pendingAsk = payload
  const eff = formatDay(p.effectiveAt) ?? ''
  say([row('billask', '1', change, formatAmount(p.from, p.currency), formatAmount(p.to, p.currency), String(p.currency ?? ''), eff, interval ?? '')])
}

async function billingApply() {
  if (!store.pendingAsk) { say([row('billfail', 'unavailable')]); return }
  const res = await api(withOrg(`${API_BILLING}/subscription/apply`), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(store.pendingAsk) })
  if (res.network || res.html) { say([row('billfail', 'unavailable')]); return }
  if (!res.ok) { say([row('billfail', billingErrorCode(res.body))]); return }
  store.pendingAsk = null
  await loadBilling(true)
  say([row('billask', '0', '', '', '', '', '', '')])
}

async function billingPlan(m) {
  const step = String(m.step ?? '')
  if (!['subscribe', 'change', 'cancel', 'resume'].includes(step)) { say([row('billfail', 'unavailable')]); return }
  const body = step === 'subscribe' || step === 'change' ? { plan: String(m.plan ?? '') } : {}
  const res = await api(withOrg(`${API_BILLING}/credits-plan/${step}`), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  if (res.network || res.html) { say([row('billfail', 'unavailable')]); return }
  if (res.ok && typeof res.body?.url === 'string') { location.href = res.body.url; return }
  if (res.ok) { await loadBilling(true); return }
  say([row('billfail', billingErrorCode(res.body))])
}

async function creditsBuy(index) {
  const pack = store.creditPacks[Number(index)]
  if (!pack) { say([row('billfail', 'unavailable')]); return }
  const res = await api(withOrg(`${API_BILLING}/checkout/one-time`), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ credits: pack.credits }) })
  if (res.network || res.html) { say([row('billfail', 'unavailable')]); return }
  if (res.ok && typeof res.body?.url === 'string') { location.href = res.body.url; return }
  say([row('billfail', billingErrorCode(res.body))])
}

async function loadGithub(disconnected = false) {
  const session = store.session = findSession()
  if (!session) { redirectLogin(); return }
  await ensureShell()
  const res = await api(withOrg(`${API_SETTINGS}/github`))
  if (res.status === 401 || ['missing_bearer', 'invalid_token'].includes(res.body?.error)) { redirectLogin(); return }
  if (res.network || res.html || !res.ok || !res.body?.data) {
    const msg = res.network || res.html ? 'The account server did not answer: not connected here.' : String(res.body?.error ?? 'Could not load GitHub settings.')
    say([row('github', 'disconnected', msg, '0', '0', '', '', '', '0', '0')])
    return
  }
  const d = res.body.data
  say([row('github', d.state ?? 'disconnected', '', d.login ?? '', d.installationCount ?? 0, d.manageUrl ?? '', d.connectPath ?? '', d.addAccountUrl ?? '', bit(d.canManage), bit(disconnected))])
}

async function githubDisconnect() {
  let res
  try {
    res = await fetch('/api/cloud/github/logout', { method: 'POST', credentials: 'include' })
  } catch {
    say([row('github', 'connected', 'The account server did not answer: not connected here.', '', '0', '', '', '', '0', '0')])
    return
  }
  const type = res.headers.get('content-type') ?? ''
  if (!res.ok || type.includes('html')) {
    say([row('github', 'connected', type.includes('html') ? 'The account server did not answer: not connected here.' : 'Could not disconnect GitHub.', '', '0', '', '', '', '0', '0')])
    return
  }
  await loadGithub(true)
}

async function signOut() {
  try { await fetch('/auth/signout', { method: 'POST', credentials: 'include', body: new FormData() }) } catch {}
  say([row('session', 'out', '', '', '')])
  navigate(LOGIN_PATH, true)
}

async function handleMessage(m) {
  const kind = m.kind
  if (kind === 'webapp-nav') { navigate(String(m.path ?? '/app'), false); return }
  if (kind === 'webapp-open') {
    const url = String(m.url ?? '')
    if (!url) return
    if (/^https?:/i.test(url) || url.startsWith('/')) location.href = url
    else location.href = url
    return
  }
  if (kind === 'webapp-copy') {
    try { await navigator.clipboard.writeText(String(m.text ?? '')) } catch {}
    return
  }
  if (kind === 'webapp-auth') { await authSubmit(m); return }
  if (kind === 'webapp-oauth') { await authOAuth(m); return }
  if (kind === 'webapp-resend') { await authResend(m); return }
  if (kind === 'webapp-reset') { await resetSubmit(m); return }
  if (kind === 'webapp-authcb-retry') { await loadAuthCallback(); return }
  if (kind === 'webapp-signout') { await signOut(); return }
  if (kind === 'webapp-export-download') { store.exportFrom = store.path === '/account/export' ? 'export' : 'profile'; await exportDownload(); return }
  if (kind === 'webapp-workspace') { await switchWorkspace(String(m.org_id ?? '')); return }
  if (kind === 'webapp-team-new') { await createTeam(String(m.name ?? '')); return }
  if (kind === 'webapp-project') { await projectAction(String(m.id ?? ''), String(m.act ?? '')); return }
  if (kind === 'webapp-profile-save') { await profileSave(m); return }
  if (kind === 'webapp-avatar-pick') { pickAvatar(); return }
  if (kind === 'webapp-avatar-remove') { await profileRemoveAvatar(); return }
  if (kind === 'webapp-app-revoke') { await profileRevokeApp(String(m.id ?? '')); return }
  if (kind === 'webapp-telegram-connect') { await telegramConnect(); return }
  if (kind === 'webapp-telegram-disconnect') { await telegramDisconnect(); return }
  if (kind === 'webapp-push-toggle') { await pushToggle(); return }
  if (kind === 'webapp-delete') { await deleteAccount(String(m.confirm ?? '')); return }
  if (kind === 'webapp-cookie-save') {
    try { localStorage.setItem('feega.consent', JSON.stringify({ analytics: Boolean(m.analytics), marketing: Boolean(m.marketing) })) } catch {}
    return
  }
  if (kind === 'webapp-github-load') { await loadGithub(false); return }
  if (kind === 'webapp-github-disconnect') { await githubDisconnect(); return }
  if (kind === 'webapp-billing-portal') { await billingPortal(); return }
  if (kind === 'webapp-billing-checkout') { await billingCheckout(m); return }
  if (kind === 'webapp-billing-preview') { await billingPreview(m); return }
  if (kind === 'webapp-billing-apply') { await billingApply(); return }
  if (kind === 'webapp-billing-plan') { await billingPlan(m); return }
  if (kind === 'webapp-credits-buy') { await creditsBuy(m.index); return }
  if (kind === 'webapp-cli-authorize') { await cliAuthorize(); return }
  if (kind === 'webapp-cli-approve') { await cliApprove(m); return }
  if (kind === 'webapp-cli-signin') {
    const params = new URLSearchParams()
    if (store.cliPort) params.set('cli_port', store.cliPort)
    if (store.cliState) params.set('cli_state', store.cliState)
    const provider = store.query.get('provider') ?? ''
    if (provider) params.set('provider', provider)
    const back = `${store.path}${queryString(store.query)}`
    params.set('next', back)
    const target = `${LOGIN_PATH}?${params}`
    navigate(target, false)
    return
  }
  if (kind === 'webapp-cli-link') {
    const href = cliLinkOf(String(m.text ?? ''))
    if (href) location.href = href
    return
  }
}

function handle(json) {
  let message = null
  try { message = JSON.parse(json) } catch { return }
  if (!message || typeof message !== 'object') return
  void handleMessage(message).catch(() => {})
}

function intercept(json, next) {
  let message = null
  try { message = JSON.parse(json) } catch {}
  if (message && typeof message.kind === 'string' && message.kind.startsWith('webapp-')) {
    handle(json)
    return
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
  }
})

function desktopShell() {
  return location.pathname === '/bridge.html' || '__TAURI_INTERNALS__' in globalThis || '__TAURI__' in globalThis
}

function localCanvas() {
  return isLocalCanvas(location.hostname, location.pathname, location.search) && !new URLSearchParams(location.search).has('route')
}

function locationTarget() {
  const params = new URLSearchParams(location.search)
  const useQuery = params.has('route')
  const raw = useQuery ? String(params.get('route') || '/login') : `${location.pathname}${location.search}${location.hash}`
  const parsed = parseTarget(raw)
  if (!parsed.external && useQuery) {
    for (const [key, value] of params) if (key !== 'route') parsed.query.set(key, value)
  }
  return { parsed, useQuery }
}

function bootRoute() {
  const { parsed, useQuery } = locationTarget()
  if (parsed.external) return
  store.useQuery = useQuery
  syncTarget(parsed)
  say(routeRows())
  void dispatchScreen()
}

function boot() {
  if (store.booted) return
  if (desktopShell() || localCanvas()) return
  if (!globalThis.blood || typeof globalThis.feegaSay !== 'function') { setTimeout(boot, 60); return }
  store.booted = true
  store.useQuery = new URLSearchParams(location.search).has('route')
  bootRoute()
}

addEventListener('popstate', () => {
  if (!store.booted) return
  if (localCanvas()) { location.reload(); return }
  const { parsed, useQuery } = locationTarget()
  if (parsed.external) return
  store.useQuery = useQuery
  syncTarget(parsed)
  say(routeRows())
  void dispatchScreen()
})

setTimeout(boot, 60)
