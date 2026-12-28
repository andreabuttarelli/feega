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
  parsePairLink,
  redirectOf,
  isLocalCanvas
} from './webapp-nav.js'
import { fetchPageData } from './webpage.js'
import { shareComments, shareEndedAt, shareRevisions, shareRoute, shareSid, shareTitle } from './share-view.js'
import { OVERLAY_CHANNEL, OVERLAY_MSG, VERDICT, changesOf, fieldItems, flat, groupOf, isOverlayMessage, overlayField, overlayMessage, pendingCount, publishedBy, remoteDrafts, scheduleFailed, setDraft, viewColumns } from './studio-view.js'
import { adminModel, adminTitle } from './admin-view.js'

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const bit = (v) => (v ? '1' : '0')
const row = (...cells) => cells.map(clean).join('\t') + '\t~'
const say = (rows) => { if (rows.length) globalThis.feegaSay?.('webapp', rows) }
const enc = (value) => encodeURIComponent(blank(value))
const STUDIO_API = '/api/v1/site-edit'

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
const PHONE_PENDING_KEY = 'feega.phone.pending'
const PHONE_LAST_KEY = 'feega.phone.last'
const PHONE_SCAN_MS = 250
const PHONE_COMMAND = 'npx feega pair'
const PAIR_WORDS = {
  other_account: 'This computer belongs to another Feega account. Sign in with the account it uses, then scan again.',
  access_off: 'Phone access is off on this computer. Run npx feega pair there again.',
  removed: 'This computer was removed from your account. Run npx feega pair there to add it again.',
  not_ready: 'This computer is not ready yet. Run npx feega pair there again.',
  key_mismatch: 'This code does not match your computer. Scan the code on its screen again.',
  offline: 'Your computer is off or asleep. Wake it and open Feega, or work in Cloud.',
  unavailable: 'Feega could not reach your computer just now. Try again in a minute.',
  not_a_link: 'That is not a Feega link. Paste the whole link your computer shows.',
  no_camera: 'This page cannot use the camera. Open the Camera app and point it at the code.',
  network: 'No connection. Check your signal and try again.'
}
const ONBOARD_ERRORS = {
  name_required: 'enter your first and last name',
  org_required: 'enter an organization name',
  org_name_default: 'pick a name of your own'
}
let pageFrame = null
let pageFrameCleanup = null
let pairVideo = null
let pairStream = null
let pairTimer = null
let pairFrame = null
let sandboxTimer = null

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
  wrapped: false,
  oauthFields: null,
  oauthEmail: '',
  oauthClient: '',
  oauthFailure: '',
  pairSignedIn: false,
  pairLoginPath: '/login',
  pairFound: null,
  confirmShown: false,
  unproven: false,
  sandbox: null,
  studioKeys: {},
  studioKeyNames: {},
  studioSession: null,
  studioFields: [],
  studioRemote: [],
  studioDrafts: {},
  studioDirty: new Map(),
  studioPending: new Set(),
  studioTimer: null,
  studioI18n: null,
  studioSaveStarted: 0,
  adminForms: {},
  adminFileNames: {}
}

export {}

function shellSurface() {
  return document.getElementById('surface') || document.body
}

function clearFrame() {
  if (pageFrameCleanup) { pageFrameCleanup(); pageFrameCleanup = null }
  if (pageFrame) { pageFrame.remove(); pageFrame = null }
}

function placeFrame(src, rect, options = {}) {
  clearFrame()
  const wrap = document.createElement('div')
  wrap.style.cssText = 'position:absolute;z-index:20;overflow:hidden;border-radius:14px;background:#fff;pointer-events:auto'
  const frame = document.createElement('iframe')
  frame.style.cssText = 'display:block;width:100%;height:100%;border:0;background:#fff'
  if (options.sandbox !== false) frame.setAttribute('sandbox', '')
  else frame.style.borderRadius = '0'
  if (options.onLoad) frame.addEventListener('load', options.onLoad)
  frame.src = src
  wrap.appendChild(frame)
  shellSurface().appendChild(wrap)
  pageFrame = wrap
  pageFrameCleanup = null
  const fit = () => {
    const [left, top, width, height] = rect()
    wrap.style.left = `${left}px`
    wrap.style.top = `${top}px`
    wrap.style.width = `${Math.max(0, width)}px`
    wrap.style.height = `${Math.max(0, height)}px`
    wrap.style.borderRadius = options.radius ?? '14px'
  }
  fit()
  window.addEventListener('resize', fit)
  const previous = pageFrameCleanup
  pageFrameCleanup = () => {
    previous?.()
    window.removeEventListener('resize', fit)
  }
  return { wrap, frame }
}

function pageVisible(pathWithSearch) {
  return `${store.path}${queryString(store.query)}` === pathWithSearch
}

function errorText(res, fallback) {
  if (res.notConnected) return 'The account server did not answer: not connected here.'
  if (res.error) return res.error
  return fallback
}

async function loadPage(pathWithSearch, onReady, onError) {
  const res = await fetchPageData(pathWithSearch)
  if (!pageVisible(pathWithSearch)) return
  if (res.redirect) { navigate(res.redirect, true); return }
  if (res.notConnected || res.error) { onError(errorText(res, 'Could not load this page.')); return }
  onReady(res.data ?? {})
}

function blank(value) {
  return value === null || value === undefined ? '' : String(value)
}

function readStored(key, area = sessionStorage) {
  try { return JSON.parse(area.getItem(key) || 'null') } catch { return null }
}

function writeStored(key, value, area = sessionStorage) {
  try { value ? area.setItem(key, JSON.stringify(value)) : area.removeItem(key) } catch { return }
}

function pairWord(outcome) {
  return PAIR_WORDS[outcome] || PAIR_WORDS.unavailable
}

function stopPairCamera() {
  if (pairTimer) { clearInterval(pairTimer); pairTimer = null }
  if (pairStream) { for (const track of pairStream.getTracks()) track.stop(); pairStream = null }
  if (pairVideo) { pairVideo.remove(); pairVideo = null }
  if (pairFrame) { pairFrame.remove(); pairFrame = null }
}

function clearPageOverlays() {
  if (sandboxTimer) { clearTimeout(sandboxTimer); sandboxTimer = null }
  if (store.studioSession) { store.studioSession.stop(); store.studioSession = null }
  if (store.studioTimer) { clearTimeout(store.studioTimer); store.studioTimer = null }
  store.studioDirty = new Map()
  store.studioPending = new Set()
  clearFrame()
  stopPairCamera()
  secureFields()
}

function secureFields() {
  const inputs = document.querySelectorAll('#access input, #access-overlay input')
  for (const input of inputs) {
    const placeholder = String(input.getAttribute('placeholder') || '')
    const secret = placeholder === 'Secret value' || placeholder.startsWith('Secret ') || /password/i.test(placeholder)
    if (secret) {
      if (input.type !== 'password') input.type = 'password'
      input.setAttribute('autocomplete', /new/i.test(placeholder) ? 'new-password' : 'off')
      input.setAttribute('spellcheck', 'false')
    }
  }
}

function rowOf(...items) {
  return row(...items)
}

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
  clearPageOverlays()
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
  if (path === '/onboarding') { await loadOnboardingName(); return }
  if (path === '/onboarding/profile') { await loadOnboardingProfile(); return }
  if (path === '/onboarding/team') { await loadOnboardingTeam(); return }
  if (path === '/welcome') { await loadWelcome(); return }
  if (path === '/oauth/authorize') { await loadOauth(); return }
  if (path === '/pair') { await loadPair(); return }
  if (shareRoute(path)) { await loadShare(); return }
  if (path === '/app/links') { await loadLinks(); return }
  if (/^\/app\/admin(\/|$)/.test(path)) { await loadAdmin(); return }
  if (path === '/app/team') { await loadTeam(); return }
  if (path === '/app/studios') { await loadStudios(); return }
  if (path === '/app/new') { await loadNewProject(); return }
  if (path === '/studio' || /^\/studio\/[^/]+$/.test(path)) { await loadStudio(); return }
  if (/^\/app\/env\/[^/]+$/.test(path)) { await loadEnv(); return }
  if (/^\/app\/sandbox\/[^/]+$/.test(path)) { await loadSandbox(); return }
  if (/^\/app\/p\/[^/]+\/?$/.test(path)) { await loadProjectEditor(); return }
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
  const rows = [row('dash', 'ready', '', shell.profile?.name ?? '', shell.profile?.email ?? user.email ?? '', shell.profile?.avatarUrl ?? '', shell.org?.id ?? '', shell.org?.name ?? '', shell.org?.slug ?? '', shell.org?.role ?? '', String(shell.creditBalance ?? 0), bit(subscribed), bit(store.unproven))]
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


async function loadOnboardingName() {
  const where = `/onboarding${queryString(store.query)}`
  await loadPage(where, (data) => {
    say([row('onboard', 'ready', blank(data.next) || '/app', bit(data.needsName), bit(data.needsOrg), blank(data.first), blank(data.last), blank(data.orgName), '')])
  }, (error) => {
    say([row('onboard', 'error', '/app', '0', '0', '', '', '', error)])
  })
}

async function onboardingSave(m) {
  const next = store.query.get('next') || '/app'
  const fields = { first: m.first, last: m.last, orgName: m.org_name, next }
  const res = await actionPost(`/onboarding?/save&next=${encodeURIComponent(next)}`, fields)
  if (res.network || res.html) { say([row('onboarderr', 'The account server did not answer: not connected here.')]); return }
  const redirect = actionRedirect(res)
  if (redirect) { navigate(redirect, true); return }
  if (res.ok) { await loadOnboardingName(); return }
  const data = actionData(res) ?? {}
  say([row('onboarderr', ONBOARD_ERRORS[data.error] || 'Could not save. Try again.')])
}

async function loadOnboardingProfile() {
  const where = `/onboarding/profile${queryString(store.query)}`
  await loadPage(where, (data) => {
    say([row('onboardprofile', 'ready', blank(data.next) || '/app', '')])
  }, (error) => {
    say([row('onboardprofile', 'error', '/app', error)])
  })
}

async function onboardingAnswers(m) {
  const next = store.query.get('next') || '/app'
  const res = await actionPost(`/onboarding/profile?/answer&next=${encodeURIComponent(next)}`, { role: m.role, setting: m.setting, teamSize: m.team_size, foundVia: m.found_via })
  if (res.network || res.html) { say([row('onboardprofile', 'ready', next, 'The account server did not answer: not connected here.')]); return }
  const redirect = actionRedirect(res)
  if (redirect) { navigate(redirect, true); return }
  if (res.ok) { navigate(next, true); return }
  say([row('onboardprofile', 'ready', next, 'pick a role and where you work, or skip')])
}

async function onboardingSkipProfile(m) {
  const next = store.query.get('next') || '/app'
  const res = await actionPost(`/onboarding/profile?/skip&next=${encodeURIComponent(next)}`, {})
  if (res.network || res.html) { say([row('onboardprofile', 'ready', next, 'The account server did not answer: not connected here.')]); return }
  const redirect = actionRedirect(res)
  if (redirect) { navigate(redirect, true); return }
  navigate(next, true)
}

async function loadOnboardingTeam() {
  const where = `/onboarding/team${queryString(store.query)}`
  await loadPage(where, (data) => {
    const roles = Array.isArray(data.roles) ? data.roles.map(String) : []
    const links = Array.isArray(data.start?.links) ? data.start.links : []
    say([row('onboardteam', 'ready', blank(data.next) || '/app', '', blank(data.start?.title), blank(data.start?.body), blank(links[0]?.label), blank(links[0]?.href), blank(links[1]?.label), blank(links[1]?.href), roles.join(','))])
  }, (error) => {
    say([row('onboardteam', 'error', '/app', error, '', '', '', '', '', '', '')])
  })
}

async function onboardingInvite(m, skip) {
  const next = store.query.get('next') || '/app'
  const path = skip ? `/onboarding/team?/skip&next=${encodeURIComponent(next)}` : `/onboarding/team?/invite&next=${encodeURIComponent(next)}`
  const res = await actionPost(path, skip ? {} : { emails: m.emails, role: m.role })
  if (res.network || res.html) { say([row('onboardteam', 'ready', next, 'The account server did not answer: not connected here.', '', '', '', '', '', '', '')]); return }
  const redirect = actionRedirect(res)
  if (redirect) { navigate(redirect, true); return }
  const data = actionData(res) ?? {}
  if (res.ok) {
    if (skip) { navigate(next, true); return }
    const results = Array.isArray(data.results) ? data.results : []
    if (!results.length) { navigate(next, true); return }
    for (const one of results) {
      const msg = one.ok ? 'invited' : blank(one.message || one.error || 'failed')
      say([row('onboardresult', bit(one.ok), one.email, msg)])
    }
    return
  }
  const msg = data.error === 'no_emails' ? 'add at least one email, or skip' : blank(data.error || 'Could not send invites. Try again.')
  say([row('onboardteam', 'ready', next, msg, '', '', '', '', '', '', '')])
}

async function loadWelcome() {
  const where = `/welcome${queryString(store.query)}`
  await loadPage(where, (data) => {
    say([row('tour', 'ready', blank(data.mode) || 'first', '')])
  }, (error) => {
    say([row('tour', 'error', 'first', error)])
  })
}

async function finishTour(m) {
  const replay = m.replay ? '&replay=1' : ''
  const res = await actionPost(`/welcome?/finish${replay}`, { status: m.status })
  if (res.network || res.html) { say([row('tour', 'error', 'first', 'The account server did not answer: not connected here.')]); return }
  const redirect = actionRedirect(res)
  if (redirect) { navigate(redirect, true); return }
  say([row('tour', 'error', 'first', 'Could not finish the tour. Try again.')])
}

async function loadOauth() {
  const where = `/oauth/authorize${queryString(store.query)}`
  await loadPage(where, (data) => {
    const fields = data.fields ?? {}
    store.oauthFields = fields
    store.oauthEmail = blank(data.email)
    store.oauthClient = blank(data.clientName)
    store.oauthFailure = blank(data.failure)
    document.title = `Connect ${blank(data.clientName) || 'an app'} — Feega`
    say([row('oauth', 'ready', '', blank(data.email), blank(data.clientName), blank(data.failure), blank(fields.response_type), blank(fields.client_id), blank(fields.redirect_uri), blank(fields.code_challenge), blank(fields.code_challenge_method), blank(fields.state), blank(fields.resource))])
  }, (error) => {
    document.title = 'Connect an app — Feega'
    say([row('oauth', 'error', error, '', '', '', '', '', '', '', '', '', '')])
  })
}

async function oauthDecide(m, allow) {
  const fields = store.oauthFields ?? {}
  const body = {
    response_type: m.response_type ?? fields.response_type ?? '',
    client_id: m.client_id ?? fields.client_id ?? '',
    redirect_uri: m.redirect_uri ?? fields.redirect_uri ?? '',
    code_challenge: m.code_challenge ?? fields.code_challenge ?? '',
    code_challenge_method: m.code_challenge_method ?? fields.code_challenge_method ?? '',
    state: m.state ?? fields.state ?? '',
    resource: m.resource ?? fields.resource ?? ''
  }
  const res = await actionPost(`/oauth/authorize?/${allow ? 'allow' : 'deny'}`, body)
  if (res.network || res.html) { say([row('oauth', 'error', 'The account server did not answer: not connected here.', '', '', '', '', '', '', '', '', '', '')]); return }
  const redirect = actionRedirect(res)
  if (redirect) {
    const parsed = parseTarget(redirect)
    if (parsed.external) { location.href = parsed.external; return }
    navigate(redirect, true)
    return
  }
  const data = actionData(res) ?? {}
  say([row('oauth', 'ready', blank(data.error || 'This request could not be completed.'), store.oauthEmail, store.oauthClient, store.oauthFailure, blank(body.response_type), blank(body.client_id), blank(body.redirect_uri), blank(body.code_challenge), blank(body.code_challenge_method), blank(body.state), blank(body.resource))])
}

async function confirmResend() {
  const res = await api('/app/confirm-link', { method: 'POST' })
  if (res.status === 401 || res.body?.error === 'signed_out') { say([row('confirm', 'error', 'Sign in to send the link.', '2')]); return }
  if (res.network || res.html) { say([row('confirm', 'error', 'The account server did not answer: not connected here.', '2')]); return }
  const result = String(res.body?.result ?? '')
  if (result === 'sent') { say([row('confirm', 'sent', 'We sent a new link. Open it to confirm your email.', '1')]); return }
  if (result === 'wait') { say([row('confirm', 'wait', 'A link was sent a moment ago. Wait a minute before asking again.', '3')]); return }
  if (result === 'proven') { say([row('confirm', 'proven', 'Your email is already confirmed.', '1')]); return }
  say([row('confirm', 'error', 'We could not send the email. Try again in a minute.', '2')])
}

async function loadPair() {
  const where = `/pair${queryString(store.query)}`
  await loadPage(where, async (data) => {
    store.pairSignedIn = Boolean(data.signedIn)
    store.pairLoginPath = blank(data.loginPath) || '/login'
    say([row('pair', 'ready', '', bit(store.pairSignedIn), store.pairLoginPath)])
    let computer = null
    if (location.hash) {
      const parsed = parsePairLink(location.href)
      if (parsed) computer = { hostId: parsed.hostId, keyPrint: parsed.keyPrint }
      history.replaceState(null, '', location.pathname)
    }
    const pending = computer ?? readStored(PHONE_PENDING_KEY)
    writeStored(PHONE_PENDING_KEY, null)
    const target = pending ?? (store.pairSignedIn ? readStored(PHONE_LAST_KEY, localStorage) : null)
    if (target?.hostId && target?.keyPrint) await beginPair(target)
  }, (error) => {
    say([row('pair', 'error', error, '0', '/login')])
  })
}

async function pairAsk(computer) {
  const res = await actionPost('/pair?/open', { hostId: computer.hostId, keyPrint: computer.keyPrint })
  if (res.network || res.html) return { outcome: 'unavailable' }
  const data = actionData(res) ?? {}
  if (res.ok) return { outcome: 'ready', ...data }
  return { outcome: blank(data.outcome || (res.status === 400 ? 'key_mismatch' : 'unavailable')) }
}

async function beginPair(computer) {
  if (!store.pairSignedIn) {
    writeStored(PHONE_PENDING_KEY, computer)
    navigate(store.pairLoginPath, true)
    return
  }
  say([row('pairscreen', 'busy', '', '')])
  await connectPair(computer)
}

async function connectPair(computer) {
  stopPairCamera()
  const answer = await pairAsk(computer)
  if (answer.outcome !== 'ready') {
    say([row('pairtrouble', pairWord(answer.outcome))])
    return
  }
  writeStored(PHONE_LAST_KEY, computer, localStorage)
  store.pairFound = computer
  const platform = answer.platform ?? ''
  say([row('pairfound', blank(answer.name) || 'Your computer', blank(platform), computer.hostId, computer.keyPrint)])
}

function startPairVideo(onCode) {
  const video = document.createElement('video')
  video.className = 'webapp-pair-video'
  video.setAttribute('playsinline', '')
  video.muted = true
  video.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:19;background:radial-gradient(circle at 50% 38%, #2c2c2c, #0b0b0b 75%)'
  const frame = document.createElement('div')
  frame.style.cssText = 'position:absolute;top:190px;left:50%;width:260px;height:260px;border-radius:34px;box-shadow:0 0 0 900px rgba(8,8,8,.62);outline:3px solid #ff5100;outline-offset:6px;transform:translateX(-50%);z-index:20;pointer-events:none'
  shellSurface().appendChild(video)
  shellSurface().appendChild(frame)
  pairVideo = video
  pairFrame = frame
  const detector = new globalThis.BarcodeDetector({ formats: ['qr_code'] })
  pairTimer = setInterval(async () => {
    const found = await detector.detect(video).catch(() => [])
    for (const item of found) {
      const parsed = parsePairLink(item.rawValue)
      if (parsed) { onCode(parsed); return }
    }
  }, PHONE_SCAN_MS)
}

async function pairScan() {
  const Detector = globalThis.BarcodeDetector
  if (!Detector || !navigator.mediaDevices?.getUserMedia) {
    say([row('pairtrouble', PAIR_WORDS.no_camera)])
    return
  }
  let stream
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }) } catch {
    say([row('pairtrouble', PAIR_WORDS.no_camera)])
    return
  }
  stopPairCamera()
  pairStream = stream
  const video = document.createElement('video')
  video.setAttribute('playsinline', '')
  video.muted = true
  video.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:19;background:radial-gradient(circle at 50% 38%, #2c2c2c, #0b0b0b 75%)'
  const frame = document.createElement('div')
  frame.style.cssText = 'position:absolute;top:190px;left:50%;width:260px;height:260px;border-radius:34px;box-shadow:0 0 0 900px rgba(8,8,8,.62);outline:3px solid #ff5100;outline-offset:6px;transform:translateX(-50%);z-index:20;pointer-events:none'
  shellSurface().appendChild(video)
  shellSurface().appendChild(frame)
  pairVideo = video
  pairFrame = frame
  video.srcObject = stream
  await video.play().catch(() => undefined)
  say([row('pairscreen', 'scan', '', '')])
  const detector = new Detector({ formats: ['qr_code'] })
  pairTimer = setInterval(async () => {
    const codes = await detector.detect(video).catch(() => [])
    for (const code of codes) {
      const parsed = parsePairLink(code.rawValue)
      if (parsed) { stopPairCamera(); await connectPair({ hostId: parsed.hostId, keyPrint: parsed.keyPrint }); return }
    }
  }, PHONE_SCAN_MS)
}

async function pairOpen() {
  if (!store.pairFound) return
  const answer = await pairAsk(store.pairFound)
  if (answer.outcome === 'ready' && answer.url) { location.assign(answer.url); return }
  say([row('pairtrouble', pairWord(answer.outcome))])
}

function shareRows(data) {
  const sid = shareSid(data, store.path)
  const ended = shareEndedAt(data.endedAt)
  const rows = [row('share', 'ready', '', sid, blank(data.projectName), ended, blank(data.status) || 'open', bit(data.hostOffline), bit(data.resting), bit(data.snapshot), blank(data.snapshotKey), bit(data.mayDecide))]
  for (const r of shareRevisions(data)) {
    rows.push(row('sharerev', r.id, r.number, r.status, enc(r.summary)))
    for (const change of r.changes) rows.push(row('sharechange', enc(change)))
    for (const verdict of r.verdicts) rows.push(row('shareverdict', enc(verdict)))
  }
  for (const c of shareComments(data)) {
    rows.push(row('sharecomment', c.id, enc(c.author), enc(c.body), enc(c.source), bit(c.resolved), bit(c.reply)))
  }
  if (data.snapshot && !data.resting) {
    const root = `/s/${sid}/snapshot/${data.snapshotKey ? `k/${data.snapshotKey}/` : ''}index.html`
    placeFrame(root, () => {
      const narrow = window.innerWidth <= 800
      if (narrow) return [16, 64, window.innerWidth - 32, Math.max(200, window.innerHeight * 0.55)]
      return [16, 64, window.innerWidth - 16 - 320 - 16 - 16, window.innerHeight - 80]
    })
  } else {
    clearFrame()
  }
  return rows
}

async function loadShare() {
  const where = `${routePath()}${queryString(store.query)}`
  await loadPage(where, async (data) => {
    document.title = shareTitle(blank(data.projectName))
    const rows = await shareRows(data)
    if (pageVisible(where)) say(rows)
  }, (error) => {
    document.title = 'Feega'
    say([row('share', 'error', enc(error), '', '', '', '', '0', '0', '0', '', '0')])
  })
}

async function shareVerdict(m) {
  const sid = store.path.split('/')[2] || ''
  const res = await actionPost(`/s/${sid}?/verdict`, { revisionId: m.revision_id, verdict: m.verdict, note: m.note })
  if (res.network || res.html) { say([row('sharenote', enc('The account server did not answer: not connected here.'))]); return }
  const redirect = actionRedirect(res)
  if (redirect) { navigate(redirect, true); return }
  if (!res.ok) {
    const data = actionData(res) ?? {}
    say([row('sharenote', enc(blank(data.error) === 'signed_out' ? 'Sign in to decide.' : 'Could not save the verdict.'))])
    return
  }
  await loadShare()
}

function linkRows(data) {
  const rows = [row('links', 'ready', '')]
  for (const l of data.links ?? []) {
    const when = l.startedAt ? new Date(l.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''
    rows.push(row('link', l.id, l.name, l.kind, l.relation, l.hostName ?? '', l.role ?? '', l.visibility, l.status, l.access, when))
  }
  return rows
}

async function loadLinks() {
  const where = `/app/links${queryString(store.query)}`
  await loadPage(where, (data) => {
    say(linkRows(data))
  }, (error) => {
    say([row('links', 'error', error)])
  })
}

async function copyLink(id) {
  const url = `${location.origin}/s/${id}`
  try { await navigator.clipboard.writeText(url) } catch {}
  say([row('linksnotice', id)])
}


const TEAM_ERRORS = {
  not_member: 'You are not in this team.',
  forbidden: 'You do not have permission to do that.',
  invalid_email: 'That email does not look right.',
  invalid_role: 'That role is not available to you.',
  already_invited: 'This email already has a pending invite.',
  already_member: 'This person is already in the team.',
  not_found: 'That no longer exists. Reload the page.',
  owner_protected: 'The owner cannot be changed. Make someone else owner first.',
  self: 'You cannot do that to yourself.',
  invalid_name: 'Give the team a name of up to 80 characters.',
  billing_only: 'Only the team owner can add an editor. You can invite viewers for free.',
  past_due: 'Payment is past due. Editors can be added again once it is paid.',
  seat_limit: 'No free seat left. Add a seat in billing first.',
  seats_required: 'No free seat left. Add a seat in billing first.'
}
const TEAM_DONE = {
  rename: 'Team renamed.',
  resend_invite: 'Invite sent again.',
  revoke_invite: 'Invite canceled.',
  invite_link: 'Link created. Copy it now, it is not shown again.',
  disable_invite_link: 'Link turned off.',
  set_role: 'Role changed.',
  remove_member: 'Member removed.',
  transfer_ownership: 'Ownership transferred.'
}

function formatWhen(iso) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const days = Math.ceil((date.getTime() - Date.now()) / 86400000)
  if (days < 0) return 'Expired'
  if (days === 0) return 'Expires today'
  return days === 1 ? 'Expires in 1 day' : `Expires in ${days} days`
}

async function loadTeam() {
  const where = `/app/team${queryString(store.query)}`
  await loadPage(where, (data) => {
    const can = data.can ?? {}
    const plan = data.plan ?? {}
    const joined = store.query.get('joined') || ''
    const rows = [row('team', 'ready', '', blank(data.org?.id), blank(data.org?.name), blank(data.userId), blank(data.role), bit(can.invite), bit(can.manageMembers), bit(can.rename), bit(can.transfer), bit(can.leave), bit(can.billing), blank(plan.plan) || 'solo', Number(plan.editors || 0), bit(plan.pastDue), blank(data.currency) || 'EUR', bit(Boolean(data.linkActive)), joined, Array.isArray(data.assignable) ? data.assignable.join(',') : '')]
    for (const w of data.workspaces ?? []) rows.push(row('teamworkspace', w.id, w.name, bit(w.id === data.org?.id)))
    for (const m of data.members ?? []) rows.push(row('teammember', m.userId, m.name ?? '', m.email, m.role))
    for (const inv of data.invites ?? []) rows.push(row('teaminvite', inv.id, inv.email, inv.role, formatWhen(inv.expiresAt)))
    say(rows)
  }, (error) => {
    say([row('team', 'error', error, '', '', '', '', '0', '0', '0', '0', '0', '0', 'solo', '0', '0', 'EUR', '0', '', '')])
  })
}

async function teamAction(m) {
  const op = m.op
  if (op === 'rename') {
    const body = { op, name: m.name }
    const res = await api(`/api/v1/orgs/${encodeURIComponent(m.org_id)}/team`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    if (res.network || res.html) { say([row('teamnotice', 'The account server did not answer: not connected here.', '2')]); return }
    if (!res.ok) { say([row('teamnotice', TEAM_ERRORS[res.body?.error] || 'Something went wrong. Try again.', '2')]); return }
    await loadTeam()
    say([row('teamnotice', TEAM_DONE.rename, '1')])
    return
  }
  if (op === 'invite') {
    const res = await api(`/api/v1/orgs/${encodeURIComponent(m.org_id)}/team`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op, email: m.email, role: m.role }) })
    if (res.network || res.html) { say([row('teamnotice', 'The account server did not answer: not connected here.', '2')]); return }
    if (!res.ok) { say([row('teamnotice', TEAM_ERRORS[res.body?.error] || res.body?.message || 'Something went wrong. Try again.', '2')]); return }
    await loadTeam()
    const body = res.body ?? {}
    if (body.email_sent === true) say([row('teamnotice', `Invite sent to ${m.email}.`, '1')])
    else say([row('teamnotice', `The invite was created but the email did not go out. Copy the link and send it yourself: ${body.accept_url ?? ''}`, '3')])
    return
  }
  const body = { op }
  if (op === 'resend_invite' || op === 'revoke_invite') body.invite_id = m.invite_id
  if (op === 'set_role') { body.user_id = m.user_id; body.role = m.role }
  if (op === 'remove_member' || op === 'transfer_ownership') body.user_id = m.user_id
  const res = await api(`/api/v1/orgs/${encodeURIComponent(m.org_id)}/team`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  if (res.network || res.html) { say([row('teamnotice', 'The account server did not answer: not connected here.', '2')]); return }
  if (!res.ok) { say([row('teamnotice', TEAM_ERRORS[res.body?.error] || res.body?.message || 'Something went wrong. Try again.', '2')]); return }
  if (op === 'leave') { navigate(DASHBOARD_PATH, true); return }
  await loadTeam()
  if (op === 'invite_link') {
    const url = res.body?.url ?? ''
    say([row('teamlink', url, TEAM_DONE.invite_link, '1')])
    return
  }
  say([row('teamnotice', TEAM_DONE[op] || 'Done.', '1')])
}

async function switchTeam(orgId) {
  const res = await api('/api/v1/orgs/active', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ org_id: orgId }) })
  if (!res.ok || res.html) { say([row('teamnotice', res.network || res.html ? 'The account server did not answer: not connected here.' : 'Could not switch team.', '2')]); return }
  rememberOrg(orgId)
  store.shell = null
  navigate('/app/team', true)
}

async function copyNotice(text, message) {
  try { await navigator.clipboard.writeText(text) } catch {}
  if (message) say([row('teamnotice', message, '1')])
}

function dotenvOf(text) {
  const out = {}
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim().replace(/^export\s+/, '')
    const eq = line.indexOf('=')
    if (!line || line.startsWith('#') || eq < 1) continue
    let value = line.slice(eq + 1).trim()
    const quote = value[0]
    if ((quote === '"' || quote === "'") && value.indexOf(quote, 1) > 0) value = value.slice(1, value.indexOf(quote, 1))
    else value = value.replace(/\s+#.*$/, '')
    out[line.slice(0, eq).trim()] = value
  }
  return out
}

function varsFor(names, env) {
  return names.filter((name) => env[name]).map((key) => ({ key, value: env[key] }))
}

async function studiosLoad() {
  const res = await api('/api/v1/site-edit/sites')
  if (res.status === 401) { redirectLogin(); return null }
  if (!res.ok || res.html) { return null }
  return res.body ?? { sites: [], teams: [] }
}

async function sendStudiosData(data, notice = '') {
  const session = findSession()
  const sites = Array.isArray(data.sites) ? data.sites : []
  const teams = Array.isArray(data.teams) ? data.teams : []
  const admin = teams.some((t) => t.canManage)
  const github = teams.find((t) => t.github)?.github ?? null
  say([row('studios', 'ready', '', session?.email ?? '', bit(admin), github?.login ?? '', bit(Boolean(github)))])
  for (const site of sites) say([row('studiossite', site.origin, site.slug, site.orgId, site.repo ?? '', 'checking', '0')])
  if (notice) say([row('studiosnote', notice, '0')])
  for (const site of sites) {
    void studioCheck(site.origin)
    void api(`/api/v1/orgs/${encodeURIComponent(site.orgId)}/team`).then((team) => {
      if (!team.ok || !team.body) return
      const members = (team.body.members ?? []).filter((x) => x.role === 'content_editor').length
      const invites = (team.body.invites ?? []).filter((x) => x.role === 'content_editor').length
      say([row('studiopeople', site.origin, String(members + invites))])
    })
  }
  if (teams.length > 0) {
    const reqs = await api('/api/v1/site-edit/admin-requests')
    if (reqs.ok && Array.isArray(reqs.body?.requests)) for (const r of reqs.body.requests) say([row('studiosrequest', r.repo)])
  }
}

async function loadStudios() {
  const data = await studiosLoad()
  if (!data) { say([row('studios', 'error', 'The account server did not answer: not connected here.', '', '0', '', '0')]); return }
  await sendStudiosData(data)
}

async function studioCheck(origin) {
  const res = await api(`/api/v1/site-edit/status?origin=${encodeURIComponent(origin)}`).catch(() => null)
  const state = res && res.ok && res.body?.state ? res.body.state : 'unreachable'
  say([row('studiostatus', origin, state)])
}

async function studiosInvite(origin, email) {
  const res = await api(`/api/v1/orgs/${encodeURIComponent(origin)}/team`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op: 'invite', email, role: 'content_editor' }) })
  if (res.network || res.html) { say([row('studiosinvite', 'The account server did not answer: not connected here.', '')]); return }
  if (res.status !== 200) { say([row('studiosinvite', TEAM_ERRORS[res.body?.error] || res.body?.message || 'Could not send the invite. Try again.', '')]); return }
  if (res.body?.email_sent === true) say([row('studiosinvite', `Invite sent to ${email}`, '')])
  else say([row('studiosinvite', `The invite was created but the email did not go out. Copy the link and send it to ${email}.`, res.body?.accept_url ?? '')])
}

async function studiosSaveSite(m) {
  const creating = m.kind === 'webapp-studios-create'
  const path = creating ? '/api/v1/site-edit/sites' : '/api/v1/site-edit/sites'
  const body = creating
    ? { origin: m.origin.trim(), repo: m.repo.trim(), branch: m.branch.trim(), root: m.root.trim() }
    : { origin: m.origin.trim(), repo: m.repo.trim(), branch: m.branch.trim(), root: m.root.trim(), previous: m.text }
  const res = await api(path, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  if (!res.ok || res.html) { say([row('studiosnote', res.network || res.html ? 'The account server did not answer: not connected here.' : String(res.body?.error ?? 'Could not save the settings'), '2')]); return }
  navigate('/app/studios', true)
}

async function studiosRemove(m) {
  const res = await api('/api/v1/site-edit/sites', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ origin: m.origin }) })
  if (!res.ok || res.html) { say([row('studiosnote', res.network || res.html ? 'The account server did not answer: not connected here.' : String(res.body?.error ?? 'Could not remove the studio'), '2')]); return }
  navigate('/app/studios', true)
}

async function studiosKeys(origin) {
  const res = await api(`/api/v1/site-edit/keys?origin=${encodeURIComponent(origin)}`)
  if (!res.ok || res.html) { say([row('studiosnote', res.network || res.html ? 'The account server did not answer: not connected here.' : String(res.body?.error ?? ''), '2')]); return }
  const keys = Array.isArray(res.body?.keys) ? res.body.keys : []
  store.studioKeyNames[origin] = keys.map((k) => k.name)
  for (const k of keys) say([row('studiokey', k.name, bit(k.published))])
}

async function studiosUploadKeys(origin, pasted) {
  const names = store.studioKeyNames[origin] ?? []
  const vars = varsFor(names, dotenvOf(pasted))
  if (!vars.length) { say([row('studiosnote', 'None of the keys the views need were found in what you pasted', '2')]); return }
  const res = await api('/api/v1/site-edit/keys', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ origin, vars }) })
  if (!res.ok || res.html) { say([row('studiosnote', res.network || res.html ? 'The account server did not answer: not connected here.' : String(res.body?.error ?? 'Could not publish the keys'), '2')]); return }
  say([row('studiosnote', `${vars.length} published to Feega, encrypted`, '1')])
  const keys = Array.isArray(res.body?.keys) ? res.body.keys : []
  for (const k of keys) say([row('studiokey', k.name, bit(k.published))])
}

async function studiosLogout() {
  try { await fetch('/api/cloud/github/logout', { method: 'POST', credentials: 'include' }) } catch {}
  navigate('/app/studios', true)
}

function studioBare(origin) {
  return String(origin ?? '').replace('://www.', '://')
}

function studioSameSite(a, b) {
  return studioBare(a) === studioBare(b)
}

function studioAlternates(origin) {
  const bare = studioBare(origin)
  if (bare !== origin) return [origin, bare]
  try {
    const url = new URL(origin)
    if (!url.hostname.includes('.') || /^[\d.]+$/.test(url.hostname) || url.hostname === 'localhost') return [origin]
    return [origin, `${url.protocol}//www.${url.host}`]
  } catch {
    return [origin]
  }
}

function studioRect() {
  const w = window.innerWidth
  const h = window.innerHeight
  return [Math.round(w * 0.54), 40, Math.round(w * 0.46), Math.max(200, h - 40)]
}

function studioApiQuery(origin, extra = {}) {
  return new URLSearchParams({ origin, ...extra }).toString()
}

function studioJson(body, method = 'POST') {
  return { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
}

async function studioRead(path, init) {
  const answer = await api(path, init)
  if (answer.status === 401) throw { signedOut: true }
  if (!answer.ok || answer.html || !answer.body) throw { failed: true }
  return answer.body
}

async function studioSettled(run) {
  try {
    const answer = await run()
    if (!answer || answer.network || answer.html) return { ok: false, error: 'Cannot reach Feega' }
    const body = answer.body ?? {}
    if (answer.ok && body.ok) return { ok: true, body }
    return { ok: false, error: body.error ?? 'Cannot reach Feega' }
  } catch {
    return { ok: false, error: 'Cannot reach Feega' }
  }
}

function makeStudioSession(origin, slug) {
  const session = {
    origin,
    slug,
    current: store.studioRoute || '/',
    ready: false,
    waiting: null,
    resolveTexts: null,
    texts: Promise.resolve([]),
    lastTexts: [],
    frame: null,
    stopped: false,
    post(message) {
      const target = session.frame?.contentWindow
      if (!target) return
      for (const one of studioAlternates(origin)) {
        try { target.postMessage(message, one) } catch {}
      }
    },
    loaded() {
      session.post(overlayMessage(OVERLAY_MSG.Hello))
    },
    show() {
      if (!store.studioPreviewOpen) { clearFrame(); session.frame = null; return }
      const placed = placeFrame(`${origin}${session.current}`, studioRect, { sandbox: false, radius: '0px', onLoad: () => session.loaded() })
      session.frame = placed.frame
    },
    openPage(route) {
      session.current = route
      session.expectTexts()
      session.show()
    },
    expectTexts() {
      session.ready = false
      session.waiting = null
      session.texts = new Promise((resolve) => {
        session.resolveTexts = resolve
        setTimeout(() => resolve([]), 4000)
      })
    },
    flush() {
      if (session.ready && session.waiting) {
        session.post(overlayMessage(OVERLAY_MSG.Fields, { fields: session.waiting }))
        session.waiting = null
      }
    },
    overlayFields() {
      return store.studioFields.map((field) => overlayField(field))
    },
    hear(data) {
      if (data.msg === OVERLAY_MSG.Ready) {
        session.ready = true
        session.lastTexts = Array.isArray(data.texts) ? data.texts : []
        const resolve = session.resolveTexts
        session.resolveTexts = null
        resolve?.(session.lastTexts)
        if (store.studioFields.length > 0 && session.waiting === null) session.waiting = session.overlayFields()
        session.flush()
      } else if (data.msg === OVERLAY_MSG.Pick) {
        store.studioFocus = data.id
      } else if (data.msg === OVERLAY_MSG.Navigate && typeof data.route === 'string' && data.route.startsWith('/')) {
        store.studioRoute = data.route
        session.current = data.route
        say([row('studioroute', enc(data.route))])
        session.expectTexts()
        session.show()
        void loadStudioFields(data.route)
      }
    },
    listener(event) {
      if (!session.frame || event.source !== session.frame.contentWindow) return
      if (!studioSameSite(event.origin, origin) || !isOverlayMessage(event.data)) return
      session.hear(event.data)
    },
    stop() {
      session.stopped = true
      window.removeEventListener('message', session.bound)
    }
  }
  session.bound = (event) => session.listener(event)
  window.addEventListener('message', session.bound)
  return session
}

function studioLoginHref() {
  return loginPathFor(`${store.path}${queryString(store.query)}`)
}

function studioProblem(problem) {
  const signedOut = Boolean(problem?.signedOut)
  say([row('studiofields', '0'), row('studioload', signedOut ? 'signedOut' : 'failed', enc(studioLoginHref()))])
}

function studioFieldRows() {
  const fields = store.studioFields
  const route = store.studioSession?.current ?? store.studioRoute ?? '/'
  const mine = store.studioRemote.filter((draft) => draft.route === route)
  const items = fieldItems(fields, store.studioDrafts, mine)
  const rows = [row('studiofields', '1')]
  for (let i = 0; i < fields.length; i += 1) {
    const field = fields[i]
    const item = items[i]
    const initial = field.template ?? field.text
    rows.push(row(
      'studiofield',
      field.id,
      field.verdict ?? 'editable',
      enc(field.text),
      enc(item.value),
      enc(initial),
      enc(field.note ?? ''),
      enc(item.section),
      enc(item.label),
      item.kind,
      enc(field.locale ?? ''),
      bit(field.template !== undefined),
      enc(item.savedBy ?? '')
    ))
  }
  const i18n = store.studioI18n
  if (i18n?.locales?.length) {
    rows.push(row('studiolocale', i18n.active ?? '', enc(i18n.locales.map((one) => one.locale).join('|'))))
  } else {
    rows.push(row('studiolocale', '', ''))
  }
  return rows
}

async function refreshStudio(initial = false) {
  const session = store.studioSession
  if (!session) return
  const origin = session.origin
  const query = studioApiQuery(origin)
  let draftsRes = null
  let schedulesRes = null
  let publishesRes = null
  let viewsRes = null
  try {
    draftsRes = await studioRead(`${STUDIO_API}/drafts?${query}`)
    schedulesRes = await studioRead(`${STUDIO_API}/schedules?${query}`)
  } catch (problem) {
    if (!session.stopped) studioProblem(problem)
    return
  }
  if (session.stopped || store.studioSession !== session) return
  if (initial) {
    try { viewsRes = await studioRead(`${STUDIO_API}/views?${query}`) } catch { viewsRes = null }
    try { publishesRes = await studioRead(`${STUDIO_API}/publishes?${query}`) } catch { publishesRes = null }
  } else {
    try { publishesRes = await studioRead(`${STUDIO_API}/publishes?${query}`) } catch { publishesRes = null }
  }
  const saved = (draftsRes.drafts ?? []).map((draft) => ({ route: draft.route, original: draft.original, text: draft.text, by: draft.by, at: draft.at, status: draft.status }))
  store.studioRemote = saved
  const route = session.current
  const mine = saved.filter((draft) => draft.route === route)
  const rows = []
  const done = publishedBy(store.studioFields, mine)
  for (const item of done) {
    for (const member of groupOf(store.studioFields, item.id)) {
      if (member.template !== undefined) member.template = item.text
      else member.text = item.text
    }
    const original = store.studioFields.find((field) => field.id === item.id)?.text
    for (const [key] of store.studioDirty) {
      if (key === original) store.studioDirty.delete(key)
    }
    rows.push(row('studiorebase', item.id, enc(item.text)))
    if (session.ready) session.post(overlayMessage(OVERLAY_MSG.Rebase, { id: item.id, text: item.text }))
  }
  const next = remoteDrafts(store.studioFields, store.studioDrafts, mine, [...store.studioPending])
  store.studioDrafts = next
  if (initial) rows.push(...studioFieldRows())
  else {
    for (const field of store.studioFields) {
      const initialValue = field.template ?? field.text
      rows.push(row('studiofieldvalue', field.id, enc(next[field.id] ?? initialValue)))
    }
  }
  rows.push(row('studioremotes'))
  for (const draft of saved) rows.push(row('studioremote', draft.route, enc(draft.original), enc(draft.text), enc(draft.by), draft.at, draft.status))
  rows.push(row('studioschedules'))
  for (const item of schedulesRes.schedules ?? []) {
    rows.push(row('studioschedule', item.id, item.status, item.runAt, enc(item.by), String(item.changes ?? 0), enc(item.error ?? '')))
  }
  rows.push(row('studioreview', String(saved.filter((draft) => draft.status === 'pending').length), bit(Boolean(draftsRes.reviewer))))
  const first = publishesRes?.undo === true ? (publishesRes.publishes?.[0] ?? null) : null
  rows.push(row('studiopublish', first?.id ?? '', enc(first?.by ?? ''), first?.at ?? ''))
  if (initial) {
    rows.push(row('studioviews'))
    for (const view of viewsRes?.views ?? []) rows.push(row('studioview', view.id, enc(view.title), enc(view.description ?? ''), enc(view.problem ?? '')))
  }
  rows.push(row('studiopreview', lastPreview === 'unavailable' ? 'unavailable' : 'live'))
  rows.push(row('studioload', '', ''))
  say(rows)
}

let lastPreview = 'live'

async function loadStudioFields(route) {
  const session = store.studioSession
  if (!session) return
  const origin = session.origin
  const found = await session.texts
  if (session.stopped || store.studioSession !== session) return
  let body = null
  try {
    body = await studioRead(`${STUDIO_API}/page`, studioJson({ origin, route, texts: found }))
  } catch (problem) {
    if (!session.stopped) studioProblem(problem)
    return
  }
  if (session.stopped || store.studioSession !== session) return
  if (!body || !body.ok) { studioProblem({ failed: true }); return }
  store.studioFields = body.fields ?? []
  store.studioDrafts = {}
  store.studioDirty = new Map()
  store.studioPending = new Set()
  store.studioI18n = body.i18n ?? null
  session.waiting = found.length > 0 ? store.studioFields.map((field) => overlayField(field)) : null
  session.flush()
  lastPreview = body.preview === 'unavailable' ? 'unavailable' : 'live'
  await refreshStudio(true)
}

function studioDraft(m) {
  const session = store.studioSession
  if (!session) return
  const fields = store.studioFields
  const group = groupOf(fields, m.id)
  if (!group.length) return
  const representative = group[0]
  const original = representative.text
  const next = setDraft(fields, store.studioDrafts, m.id, m.text)
  store.studioDrafts = next
  for (const member of group) {
    const value = next[member.id]
    const initial = member.template ?? member.text
    if (value === undefined || flat(value) === initial) session.post(overlayMessage(OVERLAY_MSG.Reset, { id: member.id }))
    else session.post(overlayMessage(OVERLAY_MSG.Draft, { id: member.id, text: value }))
  }
  const value = next[m.id]
  const initial = representative.template ?? representative.text
  if (value === undefined || flat(value) === initial) store.studioDirty.set(original, original)
  else store.studioDirty.set(original, value)
  clearTimeout(store.studioTimer)
  store.studioTimer = setTimeout(() => {
    store.studioTimer = null
    void flushStudioDirty()
  }, 350)
}

async function studioSaveDraft(route, original, text) {
  const session = store.studioSession
  if (!session) return { ok: false, error: 'Cannot reach Feega' }
  return studioSettled(() => api(`${STUDIO_API}/drafts?${studioApiQuery(session.origin)}`, studioJson({ origin: session.origin, route, original, text }, 'PUT')))
}

async function flushStudioDirty() {
  const session = store.studioSession
  if (!session || store.studioDirty.size === 0) return
  const entries = [...store.studioDirty.entries()]
  store.studioDirty = new Map()
  const ids = store.studioFields.filter((field) => store.studioDrafts[field.id] !== undefined).map((field) => field.id)
  for (const id of ids) store.studioPending.add(id)
  say([row('studiophase', 'sending', '')])
  let message = ''
  for (const [original, text] of entries) {
    const done = await studioSaveDraft(session.current, original, text)
    if (!done.ok) {
      message = done.error
      for (const [key, value] of entries) if (!store.studioDirty.has(key)) store.studioDirty.set(key, value)
      break
    }
  }
  for (const id of ids) store.studioPending.delete(id)
  if (session.stopped || store.studioSession !== session) return
  await refreshStudio(false)
  say([row('studiophase', 'idle', enc(message))])
}

async function studioDiscard() {
  const session = store.studioSession
  if (!session) return
  const originals = new Set()
  for (const field of store.studioFields) {
    if (store.studioDrafts[field.id] !== undefined || store.studioDirty.has(field.text)) {
      originals.add(field.text)
      session.post(overlayMessage(OVERLAY_MSG.Reset, { id: field.id }))
    }
  }
  clearTimeout(store.studioTimer)
  store.studioTimer = null
  store.studioDrafts = {}
  store.studioDirty = new Map()
  say([row('studiophase', 'sending', '')])
  let message = ''
  for (const original of originals) {
    const done = await studioSaveDraft(session.current, original, original)
    if (!done.ok) message = done.error
  }
  await refreshStudio(false)
  say([row('studiophase', 'idle', enc(message))])
}

async function studioPublish() {
  const session = store.studioSession
  if (!session) return
  const answer = await api(`${STUDIO_API}/publish?${studioApiQuery(session.origin)}`, studioJson({ origin: session.origin })).catch(() => null)
  let body = {}
  let ok = false
  let error = 'Cannot reach Feega'
  if (!answer || answer.network || answer.html) {
    try {
      const drafts = await studioRead(`${STUDIO_API}/drafts?${studioApiQuery(session.origin)}`)
      if ((drafts.drafts ?? []).length === 0) { ok = true; body = { ok: true, sha: '' } }
    } catch {}
  } else {
    body = answer.body ?? {}
    ok = answer.ok && body.ok === true
    error = body.error ?? 'Cannot reach Feega'
  }
  if (!ok) {
    await refreshStudio(false)
    say([row('studiophase', 'idle', enc(error))])
    return
  }
  for (const field of [...store.studioFields]) {
    const draft = store.studioDrafts[field.id]
    if (draft === undefined) continue
    for (const member of groupOf(store.studioFields, field.id)) {
      if (member.template !== undefined) member.template = draft
      else member.text = draft
    }
    if (session.ready) session.post(overlayMessage(OVERLAY_MSG.Rebase, { id: field.id, text: draft }))
  }
  store.studioDrafts = {}
  store.studioDirty = new Map()
  const sha = String(body.sha ?? '')
  await refreshStudio(false)
  const message = sha ? `Published · ${sha.slice(0, 7)}` : 'Published, waiting for the site to update'
  say([row('studiophase', 'sent', enc(message))])
}

async function studioUndo(m) {
  const session = store.studioSession
  if (!session) return
  const done = await studioSettled(() => api(`${STUDIO_API}/publishes?${studioApiQuery(session.origin)}`, studioJson({ origin: session.origin, id: m.id })))
  if (!done.ok) {
    say([row('studiophase', 'idle', enc(done.error))])
    await refreshStudio(false)
    return
  }
  store.studioDrafts = {}
  store.studioDirty = new Map()
  await loadStudioFields(session.current)
  say([row('studiophase', 'idle', enc('Publish undone'))])
}

async function studioReview(m) {
  const session = store.studioSession
  if (!session) return
  const decision = String(m.decision ?? '')
  const done = await studioSettled(() => api(`${STUDIO_API}/review?${studioApiQuery(session.origin)}`, studioJson({ origin: session.origin, decision })))
  if (!done.ok) {
    say([row('studiophase', 'idle', enc(done.error))])
    await refreshStudio(false)
    return
  }
  const message = decision === 'approve' ? 'Approved and published' : 'Sent back to draft'
  await refreshStudio(false)
  say([row('studiophase', 'idle', enc(message))])
}

async function studioScheduleAsk(m) {
  const session = store.studioSession
  if (!session) return
  const origin = session.origin
  const runChange = m.kind === 'webapp-studio-schedule-change'
  const body = runChange ? { origin, id: m.id, ...(m.run_at ? { runAt: m.run_at } : {}) } : { origin, runAt: m.run_at }
  const done = runChange
    ? await studioSettled(() => api(`${STUDIO_API}/schedules?${studioApiQuery(origin)}`, studioJson(body, 'PATCH')))
    : await studioSettled(() => api(`${STUDIO_API}/schedules?${studioApiQuery(origin)}`, studioJson(body)))
  const message = done.ok ? (runChange ? (m.run_at ? 'Rescheduled' : 'Schedule cancelled') : 'Scheduled') : done.error
  if (done.ok) await refreshStudio(false)
  say([row('studiophase', 'idle', enc(message))])
}

async function studioView(m) {
  const session = store.studioSession
  if (!session) return
  const answer = await api(`${STUDIO_API}/views?${studioApiQuery(session.origin)}`, studioJson({ origin: session.origin, id: m.id })).catch(() => null)
  if (!answer || answer.network || answer.html) {
    say([row('studioviewrows', enc(m.id), '0', enc('The account server did not answer: not connected here.'))])
    return
  }
  const body = answer.body ?? {}
  const result = body.result ?? {}
  const rows = []
  if (!answer.ok || body.ok === false || result.error) {
    rows.push(row('studioviewrows', enc(result.title ?? m.id), '0', enc(result.error ?? body.error ?? 'Could not read this view.')))
  } else {
    const list = Array.isArray(result.rows) ? result.rows : []
    rows.push(row('studioviewrows', enc(result.title ?? m.id), String(result.total ?? list.length), ''))
    for (const column of viewColumns(list)) rows.push(row('studioviewcol', enc(column)))
    for (const item of list) rows.push(row('studioviewrow', ...viewColumns(list).map((column) => enc(item?.[column] ?? ''))))
  }
  say(rows)
}

async function studioLocale(m) {
  const session = store.studioSession
  if (!session) return
  const i18n = store.studioI18n
  if (!i18n) return
  const target = (i18n.locales ?? []).find((one) => one.locale === m.locale)
  if (!target) return
  const routing = i18n.routing ?? {}
  const cookie = routing.routing === 'cookie' || routing.routing === 'subdomain'
  const path = String(target.route ?? '/').split('?')[0]
  const next = cookie ? path : target.route
  if (cookie) session.post(overlayMessage(OVERLAY_MSG.Cookie, { name: routing.cookie ?? 'locale', value: m.locale }))
  store.studioRoute = target.route
  say([row('studioroute', enc(target.route))])
  session.openPage(next)
  await loadStudioFields(target.route)
}

async function loadStudio() {
  const path = routePath()
  const slug = path.startsWith('/studio/') ? decodeURIComponent(path.slice('/studio/'.length)) : ''
  const data = await studiosLoad()
  if (store.studioSession) { store.studioSession.stop(); store.studioSession = null }
  if (!data) { say([row('studio', 'error', enc('The account server did not answer: not connected here.'), '', '', '0', '', '0', '', '', '', '', '', '', '', '')]); return }
  const session = findSession()
  const sites = Array.isArray(data.sites) ? data.sites : []
  const teams = Array.isArray(data.teams) ? data.teams : []
  const admin = teams.some((t) => t.canManage)
  const github = teams.find((t) => t.github)?.github ?? null
  if (!slug) {
    if (sites.length === 1) { navigate(`/studio/${sites[0].slug}`, true); return }
    const rows = [row('studio', 'ready', '', 'picker', session?.email ?? '', bit(admin), github?.login ?? '', bit(Boolean(github)), '', '', '', '', '', '', '', '')]
    for (const site of sites) rows.push(row('studiocard', site.origin, site.slug, site.orgId, 'checking', '0'))
    say(rows)
    return
  }
  const site = sites.find((x) => x.slug === slug)
  if (!site) {
    say([row('studio', 'ready', '', 'site', session?.email ?? '', bit(admin), github?.login ?? '', bit(Boolean(github)), slug, '', '', '', '', '', 'This site is not registered for your team.')])
    return
  }
  store.studioRoute = store.studioRoute || '/'
  store.studioPreviewOpen = true
  store.studioFields = []
  store.studioRemote = []
  store.studioDrafts = {}
  store.studioDirty = new Map()
  store.studioPending = new Set()
  store.studioI18n = null
  say([row('studio', 'ready', '', 'site', session?.email ?? '', bit(admin), github?.login ?? '', bit(Boolean(github)), slug, site.origin, site.orgId, site.repo ?? '', site.branch ?? 'main', site.root ?? '', '')])
  const pages = await api(`${STUDIO_API}/pages?origin=${encodeURIComponent(site.origin)}`).catch(() => null)
  if (pages?.ok && Array.isArray(pages.body?.pages)) {
    const rows = []
    for (const page of pages.body.pages) rows.push(row('studiopage', enc(page)))
    say(rows)
  }
  if (routePath() !== path) return
  const made = makeStudioSession(site.origin, slug)
  store.studioSession = made
  made.openPage(store.studioRoute)
  await loadStudioFields(store.studioRoute)
}

async function studioNavigate(m) {
  if (m.kind === 'webapp-studio-open') { navigate(`/studio/${encodeURIComponent(m.slug)}`, true); return }
  if (m.kind === 'webapp-studio-reload') { if (routePath() === '/studio') await loadStudio(); else navigate(routePath(), true); return }
  if (m.kind === 'webapp-studio-page') {
    const session = store.studioSession
    if (!session) return
    store.studioRoute = m.route
    session.openPage(m.route)
    await loadStudioFields(m.route)
    return
  }
  if (m.kind === 'webapp-studio-retry') {
    const session = store.studioSession
    if (!session) return
    await loadStudioFields(session.current)
    return
  }
  if (m.kind === 'webapp-studio-draft') { studioDraft(m); return }
  if (m.kind === 'webapp-studio-discard') { await studioDiscard(); return }
  if (m.kind === 'webapp-studio-publish') { await studioPublish(); return }
  if (m.kind === 'webapp-studio-undo') { await studioUndo(m); return }
  if (m.kind === 'webapp-studio-review') { await studioReview(m); return }
  if (m.kind === 'webapp-studio-schedule' || m.kind === 'webapp-studio-schedule-change') { await studioScheduleAsk(m); return }
  if (m.kind === 'webapp-studio-view') { await studioView(m); return }
  if (m.kind === 'webapp-studio-locale') { await studioLocale(m); return }
  if (m.kind === 'webapp-studio-preview') {
    store.studioPreviewOpen = Boolean(m.open)
    const session = store.studioSession
    if (!session) return
    if (store.studioPreviewOpen) session.show()
    else { clearFrame(); session.frame = null }
    return
  }
  if (m.kind === 'webapp-studio-keys') { await studiosKeys(m.origin); return }
  if (m.kind === 'webapp-studio-keys-upload') { await studiosUploadKeys(m.origin, m.text); return }
  if (m.kind === 'webapp-studio-invite') { await studiosInvite(m.origin, m.text); return }
  if (m.kind === 'webapp-studio-save') {
    const res = await api('/api/v1/site-edit/sites', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ origin: m.origin.trim(), repo: m.repo.trim(), branch: m.branch.trim(), root: m.root.trim(), previous: m.text }) })
    if (!res.ok || res.html) { say([row('studionote', enc(res.network || res.html ? 'The account server did not answer: not connected here.' : String(res.body?.error ?? 'Could not save the settings')), '2')]); return }
    navigate(routePath(), true)
    return
  }
  if (m.kind === 'webapp-studio-create') {
    const res = await api('/api/v1/site-edit/sites', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ origin: m.origin.trim(), repo: m.repo.trim(), branch: m.branch.trim(), root: m.root.trim() }) })
    if (!res.ok || res.html) { say([row('studionote', enc(res.network || res.html ? 'The account server did not answer: not connected here.' : String(res.body?.error ?? 'Could not register the site')), '2')]); return }
    navigate('/app/studios', true)
    return
  }
  if (m.kind === 'webapp-studio-remove') {
    const res = await api('/api/v1/site-edit/sites', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ origin: m.origin }) })
    if (!res.ok || res.html) { say([row('studionote', enc(res.network || res.html ? 'The account server did not answer: not connected here.' : String(res.body?.error ?? 'Could not remove the studio')), '2')]); return }
    navigate('/app/studios', true)
    return
  }
  if (m.kind === 'webapp-studio-copy') {
    const snippet = `<script src="${location.origin}/feega-site.js" defer></script>`
    try { await navigator.clipboard.writeText(snippet) } catch {}
    return
  }
  if (m.kind === 'webapp-studio-github-logout') { await studiosLogout(); return }
}

const ENV_ERRORS = {
  shape: 'That is not a key and value.',
  bad_name: 'A key name is letters, numbers and underscores only, starting with a letter or underscore.',
  reserved: 'That key name is reserved.',
  bad_value: 'That value is not valid.',
  too_long: 'That value is too long.',
  too_many: 'Too many keys.',
  duplicate: 'The same key appears twice.'
}

async function loadEnvData(projectId, name, editor) {
  if (!editor) { say([row('env', 'ready', '', projectId, name, '0', '', '')]); return }
  const [listed, status] = await Promise.all([api(`/api/v1/projects/${encodeURIComponent(projectId)}/env`), api(`/api/cloud/sandbox/status?project=${encodeURIComponent(projectId)}`)])
  if (!pageVisible(`/app/env/${projectId}`) && routePath() !== `/app/env/${projectId}`) return
  const stored = listed.ok && Array.isArray(listed.body?.vars) ? listed.body.vars.map((v) => v.key) : []
  const needed = status.ok && Array.isArray(status.body?.app?.env) ? status.body.app.env : []
  say([row('env', 'ready', '', projectId, name, '1', stored.join(','), needed.join(','))])
  if (!listed.ok) say([row('envnotice', listed.network || listed.html ? 'The account server did not answer: not connected here.' : String(listed.body?.error ?? 'Could not load the keys.'), '2')])
}

async function loadEnv() {
  const path = routePath()
  const where = `${path}${queryString(store.query)}`
  const slug = path.split('/')[3] || ''
  await loadPage(where, async (data) => {
    const project = blank(data.project) || slug
    const name = blank(data.name) || project
    store.env = { project, name, editor: Boolean(data.editor) }
    await loadEnvData(project, name, Boolean(data.editor))
  }, (error) => {
    say([row('env', 'error', error, slug, '', '0', '', '')])
  })
}

async function envSave(m) {
  const env = store.env
  if (!env) return
  const res = await api(`/api/v1/projects/${encodeURIComponent(env.project)}/env`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ vars: [{ key: m.key, value: m.value }] }) })
  if (!res.ok || res.html) {
    const code = String(res.body?.error ?? '')
    say([row('envclear', res.network || res.html ? 'The account server did not answer: not connected here.' : ENV_ERRORS[code] || `Could not save ${code || 'the key'}.`, '2')])
    return
  }
  await loadEnvData(env.project, env.name, env.editor)
  say([row('envclear', 'Key saved.', '1')])
}

async function envRemove(m) {
  const env = store.env
  if (!env) return
  const res = await api(`/api/v1/projects/${encodeURIComponent(env.project)}/env?key=${encodeURIComponent(m.key)}`, { method: 'DELETE' })
  if (!res.ok || res.html) { say([row('envnotice', res.network || res.html ? 'The account server did not answer: not connected here.' : 'Could not remove the key.', '2')]); return }
  await loadEnvData(env.project, env.name, env.editor)
  say([row('envclear', 'Key removed.', '1')])
}

const SANDBOX_STAGES = { creating: 'creating the sandbox', installing: 'fetching the repository', starting: 'installing and starting', stopping: 'saving your last changes, then opening' }
const SANDBOX_ERRORS = {
  github_not_connected: ['Connect GitHub to open this project', 'connect_github', '/api/cloud/github?next='],
  view_only: ['You are not a member of this project. Ask its team for edit access.', 'dashboard', '/app'],
  project_not_found: ['This project does not exist or you cannot see it.', 'dashboard', '/app'],
  invalid_project: ['This project link is not valid.', 'dashboard', '/app'],
  project_has_no_repo: ['This project has no repository to open.', 'dashboard', '/app'],
  sandbox_not_configured: ['Feega Cloud sandboxes are not set up yet.', 'none', '']
}
const SANDBOX_REFUSALS = {
  out_of_credits: ['You used this month\'s credits.', 'buy_credits', '/app/settings/billing'],
  needs_plan: ['Cloud sandboxes run your app in the browser from any device, part of Feega Cloud.', 'upgrade', '/app/settings/billing'],
  not_allowed: ['Feega Cloud is not enabled for your team.', 'none', ''],
  killed: ['Sandboxes are switched off by Feega right now.', 'none', ''],
  unconfigured: ['Feega Cloud sandboxes are not set up yet, so none can start.', 'none', ''],
  cap_daily: ['Your team reached its daily sandbox limit. Try again tomorrow.', 'none', ''],
  cloud_full: ['Cloud is full for today.', 'none', ''],
  no_machines: ['Every Cloud machine is in use right now. Your work is saved. Try again in a few minutes.', 'none', ''],
  cap_monthly: ['Your team reached its monthly sandbox limit.', 'none', ''],
  email_unconfirmed: ['Confirm your email to open a sandbox.', 'none', ''],
  account_too_new: ['Sandboxes open 24 hours after sign-up, or right away on Feega Cloud.', 'none', ''],
  too_many_starts: ['This project failed to start three times in a row. Try again in a few minutes.', 'none', ''],
  unsaved_changes: ['Another sandbox has unsaved changes. Save them, then try again.', 'none', ''],
  no_commit: ['This project has no commit to open yet.', 'none', ''],
  paused_review: ['Sandboxes are paused for your account while we review its use.', 'none', ''],
  limit_concurrent: ['You have reached the number of sandboxes that can run at once. Stop one first.', 'none', ''],
  limit_daily: ['You used your sandbox hours for today. Try again later.', 'none', ''],
  env_unreadable: ['A variable is unreadable. Replace it in Environment variables.', 'env_vars', '']
}

function sandboxRow(fields) {
  const s = store.sandbox ?? {}
  return row('sandbox', fields.state ?? 'ready', fields.error ?? '', s.projectId ?? '', s.name ?? '', bit(s.member), bit(s.canManage), fields.phase ?? 'opening', fields.message ?? '', fields.action ?? 'none', fields.href ?? '', (fields.apps ?? []).join(','), fields.notice ?? '', fields.saved_text ?? '', fields.saved_href ?? '', fields.credits_notice ?? '', fields.cap_notice ?? '', fields.status_state ?? '', fields.sid ?? '')
}

function sandboxProblem(reply) {
  if (!reply) return { phase: 'failed', message: 'That did not work.', action: 'retry' }
  const { status, body } = reply
  const why = body?.why
  if (body?.outcome === 'refused') {
    if (why === 'limit_concurrent' && body.rival?.id) {
      store.sandboxRival = body.rival
      return { phase: 'blocked', message: `${body.rival.name} is running with other people in it.`, action: 'swap', href: '' }
    }
    const hit = SANDBOX_REFUSALS[why]
    if (hit) return { phase: 'blocked', message: hit[0], action: hit[1], href: hit[2] ? (hit[1] === 'connect_github' ? `${hit[2]}${encodeURIComponent(routePath())}` : hit[2]) : '' }
    return { phase: 'blocked', message: `Not available right now (${String(why).replace('_', ' ')}).`, action: 'none', href: '' }
  }
  if (body?.error && SANDBOX_ERRORS[body.error]) {
    const hit = SANDBOX_ERRORS[body.error]
    return { phase: 'blocked', message: hit[0], action: hit[1], href: hit[1] === 'connect_github' ? `${hit[2]}${encodeURIComponent(routePath())}` : hit[2] }
  }
  if (status >= 500) return { phase: 'failed', message: 'That did not work.', action: 'retry' }
  if (status >= 400) return { phase: 'blocked', message: 'This request was refused.', action: 'dashboard', href: '/app' }
  return null
}

async function sandboxReply(res) {
  const body = res && typeof res.body === 'object' ? res.body : {}
  return { status: res?.status ?? 0, body }
}

async function pollSandbox() {
  const s = store.sandbox
  if (!s) return
  const res = await api(`/api/cloud/sandbox/status?project=${encodeURIComponent(s.projectId)}`)
  if (!store.sandbox || store.sandbox.projectId !== s.projectId) return
  if (!res.ok || res.html) {
    const problem = sandboxProblem(await sandboxReply(res)) ?? { phase: 'failed', message: 'That did not work.', action: 'retry' }
    say([sandboxRow({ ...problem, status_state: s.statusState ?? '' })])
    return
  }
  const status = res.body ?? {}
  s.statusState = status.state ?? null
  const state = status.state ?? null
  const app = status.app ?? null
  const sid = status.sid ?? null
  const base = { status_state: state ?? '', sid: sid ?? '', notice: status.notice ?? '' }
  if (sid && (state === 'running' || state === 'warning')) store.sandboxSid = sid
  const enters = (state === 'running' || state === 'warning') && app?.state === 'up'
  if (state && SANDBOX_STAGES[state]) {
    say([sandboxRow({ ...base, phase: 'opening', message: SANDBOX_STAGES[state], action: 'none' })])
  } else if (state === 'failed') {
    say([sandboxRow({ ...base, phase: 'failed', message: status.failedReason || 'This did not open.', action: s.member ? 'retry' : 'none' })])
  } else if ((state === 'running' || state === 'warning') && status.warnInMs != null) {
    say([sandboxRow({ ...base, phase: 'warning', message: `Stops in ${Math.ceil(status.warnInMs / 1000)} s`, action: s.member ? 'stay' : 'none' })])
  } else if ((state === 'running' || state === 'warning') && app?.state === 'up') {
    say([sandboxRow({ ...base, phase: 'ready', message: 'Your project is live.', action: 'open_editor', href: sid ? `/s/${sid}` : '' })])
    if (sid) { navigate(`/s/${sid}`, true); return }
  } else if ((state === 'running' || state === 'warning') && app?.state === 'down') {
    const apps = s.member && Array.isArray(app.apps) ? app.apps.map((a) => a.name || a.id || String(a)) : []
    const message = apps.length ? `This repository holds ${apps.length} apps. Pick the one to open.` : (app.reason || app.output || 'The app is not running.')
    say([sandboxRow({ ...base, phase: 'no_app', message, action: 'open_editor', href: sid ? `/s/${sid}` : '', apps })])
  } else if ((state === 'running' || state === 'warning') && app?.state === 'starting') {
    say([sandboxRow({ ...base, phase: 'opening', message: 'starting the app', action: 'none' })])
  } else if ((state === 'running' || state === 'warning') && !app) {
    say([sandboxRow({ ...base, phase: 'ready', message: 'Your project is live.', action: 'open_editor', href: sid ? `/s/${sid}` : '' })])
    if (sid) { navigate(`/s/${sid}`, true); return }
  } else {
    const asleep = state === null || state === 'stopped' || state === 'failed' || state === 'deleted' || state === 'stopping'
    if (s.member && state !== 'stopping' && asleep && !s.started) {
      s.started = true
      await openSandbox()
      return
    }
    if (s.member) say([sandboxRow({ ...base, phase: 'asleep', message: 'Paused to save resources. Wake it to keep editing.', action: 'wake' })])
    else say([sandboxRow({ ...base, phase: 'asleep', message: 'Host offline. Read only.', action: 'none' })])
  }
  if (sandboxTimer) clearTimeout(sandboxTimer)
  if (store.sandbox && store.sandbox.projectId === s.projectId && routePath().startsWith('/app/sandbox/')) sandboxTimer = setTimeout(() => { void pollSandbox() }, 4000)
}

async function openSandbox() {
  const s = store.sandbox
  if (!s || s.opening) return
  s.opening = true
  say([sandboxRow({ phase: 'opening', message: 'creating the sandbox', action: 'none' })])
  const res = await api('/api/cloud/sandbox/open', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: s.projectId }) })
  s.opening = false
  if (!store.sandbox || store.sandbox.projectId !== s.projectId) return
  const reply = await sandboxReply(res)
  if (!res.ok || res.html) {
    const problem = sandboxProblem({ status: res.status, body: res.html ? {} : reply.body }) ?? { phase: 'failed', message: 'That did not work.', action: 'retry' }
    say([sandboxRow(problem)])
    return
  }
  const body = reply.body
  if (body.outcome === 'refused') {
    const problem = sandboxProblem(reply)
    say([sandboxRow(problem)])
    return
  }
  if (body.outcome === 'joined' && body.sid) { navigate(`/s/${body.sid}`, true); return }
  if (body.state && body.sid) store.sandboxSid = body.sid
  await pollSandbox()
}

async function sandboxAct(m) {
  const s = store.sandbox
  if (!s) return
  if (m.op === 'reload') { await loadSandboxStart(s); return }
  if (m.op === 'open' || m.op === 'retry' || m.op === 'wake') { await openSandbox(); return }
  if (m.op === 'stay') {
    await api('/api/cloud/sandbox/stay', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: s.projectId }) })
    await pollSandbox()
    return
  }
  if (m.op === 'app') {
    const res = await api('/api/cloud/sandbox/app', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: s.projectId, app: m.app }) })
    if (!res.ok) say([sandboxRow({ phase: 'failed', message: 'Could not choose that app.', action: 'retry' })])
    await pollSandbox()
    return
  }
  if (m.op === 'swap' && store.sandboxRival?.id) {
    await api('/api/cloud/sandbox/stop', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: store.sandboxRival.id }) })
    store.sandboxRival = null
    await openSandbox()
    return
  }
}

async function loadSandboxStart(s) {
  s.started = true
  await openSandbox()
}

async function loadSandbox() {
  const path = routePath()
  const id = path.split('/')[3] || ''
  const where = `${path}${queryString(store.query)}`
  await loadPage(where, async (data) => {
    store.sandbox = { projectId: blank(data.project) || id, name: blank(data.name) || id, member: Boolean(data.member), canManage: Boolean(data.canManage), started: false, opening: false, statusState: null }
    say([sandboxRow({ state: 'ready', phase: 'opening', message: 'creating the sandbox', action: 'none' })])
    await pollSandbox()
  }, (error) => {
    store.sandbox = null
    say([row('sandbox', 'error', error, id, '', '0', '0', 'failed', '', 'none', '', '', '', '', '', '', '', '', '')])
  })
}

async function loadProjectEditor() {
  const path = routePath()
  const where = `${path}${queryString(store.query)}`
  const slug = path.split('/')[3] || ''
  await loadPage(where, (data) => {
    const draft = slug === 'new'
    const draftName = store.query.get('name') || ''
    const detail = draft && draftName ? `New project draft: ${draftName} (${store.query.get('stack') || 'next'}, ${store.query.get('template') || 'landing'})` : ''
    const projectName = draft ? (draftName || 'New project') : slug.replace('--', '/')
    say([row('editor', 'ready', '', slug, projectName, blank(data.access) || 'open', String(data.editors ?? 0), data.freeDaysLeft != null ? String(data.freeDaysLeft) : '', String(data.teamBanner?.editors ?? 0), blank(data.email) || blank(findSession()?.email), detail)])
  }, (error) => {
    say([row('editor', 'error', error, slug, '', 'open', '0', '', '0', '', '')])
  })
}

const ADMIN_TITLES = {
  '/app/admin/stats': 'Overview',
  '/app/admin/stats/growth': 'Growth',
  '/app/admin/stats/adoption': 'Adoption',
  '/app/admin/stats/collaboration': 'Collaboration',
  '/app/admin/stats/geography': 'Geography',
  '/app/admin/stats/realtime': 'Realtime',
  '/app/admin/stats/retention': 'Retention',
  '/app/admin/stats/usage': 'Usage',
  '/app/admin/stats/projects': 'Projects',
  '/app/admin/stats/billing': 'Billing',
  '/app/admin/stats/sandboxes': 'Sandboxes',
  '/app/admin/stats/traffic': 'Traffic',
  '/app/admin/stats/funnel': 'Funnel',
  '/app/admin/stats/errors': 'Errors',
  '/app/admin/stats/sources': 'Sources',
  '/app/admin/stats/devices': 'Devices',
  '/app/admin/crm': 'Today',
  '/app/admin/crm/contacts': 'Contacts',
  '/app/admin/crm/pipeline': 'Pipeline',
  '/app/admin/crm/influencers': 'Influencers',
  '/app/admin/crm/templates': 'Email templates',
  '/app/admin/crm/import': 'Import'
}

function adminFieldRows(form) {
  const rows = []
  rows.push(row('adminform', enc(form.id), enc(form.action), form.method, enc(form.submit), bit(form.auto)))
  store.adminForms[form.id] = form
  for (const field of form.fields ?? []) {
    rows.push(row('adminfield', enc(field.name), enc(field.label), field.type, enc(field.value), enc(field.placeholder), enc(field.file_name ?? ''), bit(field.required), bit(field.checked)))
    for (let i = 0; i < (field.options ?? []).length; i += 1) {
      rows.push(row('adminoption', enc(field.options[i]), enc((field.optionLabels ?? [])[i] ?? field.options[i])))
    }
  }
  return rows
}

function emitAdminRows(model, path) {
  const rows = [row('admin', 'ready', '', path, enc(model.title))]
  const addLinks = (title, items) => {
    rows.push(row('adminlinks', enc(title)))
    for (const link of items ?? []) rows.push(row('adminlinkitem', enc(link.label), enc(link.href), bit(link.active), bit(link.external)))
  }
  for (const block of model.blocks ?? []) {
    if (block.kind === 'heading') rows.push(row('adminh', String(block.level ?? 2), enc(block.text)))
    else if (block.kind === 'note') rows.push(row('adminnote', block.tone ?? 'plain', enc(block.text)))
    else if (block.kind === 'tiles') {
      rows.push(row('admintiles'))
      for (const tile of block.items ?? []) rows.push(row('admintile', enc(tile.value), enc(tile.label)))
    } else if (block.kind === 'chart') {
      rows.push(row('adminchart', block.valueKind === 'money' ? 'money' : 'count', enc(block.currency ?? ''), enc(block.unit ?? 'day'), enc(block.valueName ?? 'Per day'), enc(block.totalName ?? 'Cumulative'), enc(block.noteName ?? ''), enc(block.label ?? '')))
      for (const point of block.points ?? []) {
        rows.push(row('adminpoint', enc(point.day), String(point.value ?? 0), bit(point.total !== null && point.total !== undefined), String(point.total ?? 0), bit(point.partial), enc(point.note ?? '')))
      }
    } else if (block.kind === 'table') {
      rows.push(row('admintable', enc(block.title ?? ''), ...(block.columns ?? []).map(enc)))
      const tableRows = block.rows ?? []
      for (let r = 0; r < tableRows.length; r += 1) {
        const cells = tableRows[r].cells ?? []
        rows.push(row('adminrow', ...cells.map((cell) => enc(cell.text))))
        for (let c = 0; c < cells.length; c += 1) {
          if (cells[c].href) rows.push(row('adminlink', String(r), String(c), enc(cells[c].href), bit(cells[c].external)))
        }
      }
    } else if (block.kind === 'bars') {
      rows.push(row('adminbars', enc(block.title ?? '')))
      for (const bar of block.rows ?? []) {
        rows.push(row('adminbar', enc(bar.label), enc(bar.count), enc(bar.share), enc(bar.rate), String(bar.width ?? 0), String(bar.active ?? -1), enc(bar.detail)))
      }
    } else if (block.kind === 'links') addLinks(block.title, block.items)
    else if (block.kind === 'form') rows.push(...adminFieldRows(block.form))
    else if (block.kind === 'timeline') {
      rows.push(row('admintimeline'))
      for (const item of block.items ?? []) rows.push(row('admintime', enc(item.kind), enc(item.body), enc(item.sub), enc(item.time)))
    } else if (block.kind === 'preview') rows.push(row('adminpreview', enc(block.subject), enc(block.body)))
    else if (block.kind === 'prepared') rows.push(row('adminprepared', enc(block.subject), enc(block.body)))
    else if (block.kind === 'range') {
      addLinks('Date range', block.filter?.links ?? [])
      if (block.filter?.form) rows.push(...adminFieldRows(block.filter.form))
    } else if (block.kind === 'today') {
      rows.push(row('admintoday', enc(block.title), String(block.count ?? 0), enc(block.empty ?? '')))
      for (const item of block.items ?? []) rows.push(row('admintodayitem', enc(item.label), enc(item.text), enc(item.when), enc(item.href)))
    }
  }
  return rows
}

async function loadAdmin(formResult = null) {
  const path = routePath()
  const where = `${path}${queryString(store.query)}`
  store.adminForms = {}
  say([row('admin', 'loading', '', path, adminTitle(path))])
  await loadPage(where, (data) => {
    store.adminForms = {}
    const model = adminModel(path, data, { search: queryString(store.query), form: formResult })
    say(emitAdminRows(model, path))
  }, (error) => {
    say([row('admin', 'error', enc(error), path, enc(adminTitle(path)))])
  })
}

async function actionPostForm(path, body) {
  try {
    const res = await fetch(path, { method: 'POST', credentials: 'include', headers: { 'x-sveltekit-action': 'true' }, body })
    const type = res.headers.get('content-type') ?? ''
    if (!type.includes('json')) return { ok: false, html: true, status: res.status, json: null }
    const text = await res.text()
    let json = null
    try { json = JSON.parse(text) } catch { json = null }
    return { ok: res.ok, html: false, status: res.status, json }
  } catch {
    return { ok: false, network: true, status: 0, html: false, json: null }
  }
}

async function adminSubmit(m) {
  const form = store.adminForms[m.form] ?? null
  const values = Array.isArray(m.values) ? m.values : []
  const method = String(m.method || form?.method || 'POST').toUpperCase()
  if (method === 'GET') {
    const params = new URLSearchParams()
    for (let i = 0; i < values.length; i += 1) {
      const field = form?.fields?.[i] ?? { name: values[i].name, type: 'text' }
      const value = String(values[i]?.value ?? '')
      if (field.type === 'checkbox' && value !== 'on') continue
      if (field.type === 'file') continue
      if (value === '' && field.type !== 'hidden') continue
      params.append(values[i]?.name ?? field.name, value)
    }
    const search = params.toString()
    navigate(search ? `${store.path}?${search}` : store.path, false)
    return
  }
  const data = new FormData()
  for (let i = 0; i < values.length; i += 1) {
    const name = values[i]?.name ?? form?.fields?.[i]?.name ?? ''
    const field = form?.fields?.[i] ?? { name, type: 'text' }
    const value = String(values[i]?.value ?? '')
    if (field.type === 'file') {
      if (!value) continue
      const fileName = store.adminFileNames[`${m.form}|${name}`] || 'file'
      data.append(name, new File([value], fileName))
    } else if (field.type === 'checkbox') {
      if (value) data.append(name, value)
    } else {
      data.append(name, value)
    }
  }
  const res = await actionPostForm(`${store.path}${String(m.action || '')}`, data)
  if (res.network || res.html) {
    say([row('adminnote', 'error', enc('The account server did not answer: not connected here.')), row('adminbusy', '0')])
    return
  }
  const redirect = actionRedirect(res)
  if (redirect) { navigate(redirect, true); return }
  const outcome = actionData(res) ?? {}
  await loadAdmin(res.ok && !outcome.error ? outcome : outcome)
}

function pickAdminFile(form, name) {
  const input = document.createElement('input')
  input.type = 'file'
  input.style.display = 'none'
  document.body.appendChild(input)
  input.onchange = async () => {
    const file = input.files?.[0]
    input.remove()
    if (!file) return
    const text = await file.text().catch(() => '')
    store.adminFileNames[`${form}|${name}`] = file.name
    say([row('adminfile', enc(form), enc(name), enc(file.name), enc(text))])
  }
  input.click()
}

async function newProjectTab(m) {
  window.open(String(m.url ?? ''), '_blank', 'noopener')
}

async function loadNewProject() {}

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
  const guard = await fetchPageData(`/app${queryString(store.query)}`)
  if (guard.redirect) { navigate(guard.redirect, true); return }
  store.unproven = Boolean(guard.data?.emailUnproven)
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
  if (kind === 'webapp-onboarding-save') { await onboardingSave(m); return }
  if (kind === 'webapp-onboarding-answers') { await onboardingAnswers(m); return }
  if (kind === 'webapp-onboarding-skip') { await onboardingSkipProfile(m); return }
  if (kind === 'webapp-onboarding-invite') { await onboardingInvite(m, false); return }
  if (kind === 'webapp-onboarding-invite-skip') { await onboardingInvite(m, true); return }
  if (kind === 'webapp-tour-finish') { await finishTour(m); return }
  if (kind === 'webapp-oauth-allow') { await oauthDecide(m, true); return }
  if (kind === 'webapp-oauth-deny') { await oauthDecide(m, false); return }
  if (kind === 'webapp-confirm-resend') { await confirmResend(); return }
  if (kind === 'webapp-pair-connect') {
    const parsed = parsePairLink(String(m.text ?? ''))
    if (!parsed) { say([row('pairtrouble', PAIR_WORDS.not_a_link)]); return }
    await beginPair({ hostId: parsed.hostId, keyPrint: parsed.keyPrint })
    return
  }
  if (kind === 'webapp-pair-scan') { await pairScan(); return }
  if (kind === 'webapp-pair-open') { await pairOpen(); return }
  if (kind === 'webapp-pair-back') { stopPairCamera(); return }
  if (kind === 'webapp-share-verdict') { await shareVerdict(m); return }
  if (kind === 'webapp-links-copy') { await copyLink(String(m.text ?? '')); return }
  if (kind === 'webapp-team-op') { await teamAction(m); return }
  if (kind === 'webapp-team-switch') { await switchTeam(String(m.org_id ?? '')); return }
  if (kind === 'webapp-team-copy') { await copyNotice(String(m.name ?? ''), ''); return }
  if (kind === 'webapp-studios-check') { await studioCheck(String(m.origin ?? '')); return }
  if (kind === 'webapp-studios-invite') { await studiosInvite(String(m.origin ?? ''), String(m.text ?? '')); return }
  if (kind === 'webapp-studios-create' || kind === 'webapp-studios-save') { await studiosSaveSite(m); return }
  if (kind === 'webapp-studios-remove') { await studiosRemove(m); return }
  if (kind === 'webapp-studios-keys') { await studiosKeys(String(m.origin ?? '')); return }
  if (kind === 'webapp-studios-keys-upload') { await studiosUploadKeys(String(m.origin ?? ''), String(m.text ?? '')); return }
  if (kind === 'webapp-studios-github-logout') { await studiosLogout(); return }
  if (kind.startsWith('webapp-studio-')) { await studioNavigate(m); return }
  if (kind === 'webapp-env-save') { await envSave(m); return }
  if (kind === 'webapp-env-remove') { await envRemove(m); return }
  if (kind === 'webapp-sandbox-act') { await sandboxAct(m); return }
  if (kind === 'webapp-new-tab') { await newProjectTab(m); return }
  if (kind === 'webapp-admin-submit') { await adminSubmit(m); return }
  if (kind === 'webapp-admin-pick') { pickAdminFile(String(m.form ?? ''), String(m.name ?? '')); return }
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

const sendBefore = globalThis.feegaSend
globalThis.feegaSend = (json) => intercept(json, sendBefore)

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
  const watch = () => {
    const root = document.getElementById('access')
    const over = document.getElementById('access-overlay')
    if (!root || !over) { setTimeout(watch, 100); return }
    const observer = new MutationObserver(secureFields)
    for (const node of [root, over]) observer.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ['placeholder', 'type'] })
    secureFields()
  }
  watch()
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
