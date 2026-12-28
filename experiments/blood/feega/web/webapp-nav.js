export const RETURN_PARAM = 'next'
export const INVITE_PARAM = 'invite_token'
export const INVITE_ERROR_PARAM = 'invite_error'
export const SIGN_IN_ERROR_PARAM = 'error'

export const HOME_PATH = '/'
export const LOGIN_PATH = '/login'
export const DASHBOARD_PATH = '/app'
export const STUDIO_PATH = '/studio'
export const NEW_PROJECT_PATH = '/app/p/new'
export const BLOCKED_SIGNUP_MESSAGE = 'Please use a work or personal email address.'

const PROBE_ORIGIN = 'https://return.invalid'
const SAFE_START = /^\/(?![/\\])/
const CONTROL_CHAR = /[\u0000-\u001f\u007f]/
const REPO = /^[\w.-]+\/[\w.-]+$/
const SLUG_SEPARATOR = '--'
const KEPT_PROJECT_PARAMS = ['ref', 'room', 'path']
const PROJECT_PATH = '/app/p'
const ENV_PATH = '/app/env'
const SANDBOX_PATH = '/app/sandbox'
const SANDBOX_PAGE = /^\/app\/sandbox\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const ENV_PAGE = /^\/app\/env\/[^/]+$/
const PROJECT_PAGE = /^\/app\/p\/[^/]+\/?$/
const CONTACT_PATH = /^\/app\/admin\/crm\/contacts\/[^/]+$/
const INFLUENCER_PATH = /^\/app\/admin\/crm\/influencers\/[^/]+$/

const ADMIN_HOME = '/app/admin/stats'
const CRM_HOME = '/app/admin/crm'
const ADMIN_PAGES = [
  ADMIN_HOME,
  `${ADMIN_HOME}/growth`,
  `${ADMIN_HOME}/adoption`,
  `${ADMIN_HOME}/collaboration`,
  `${ADMIN_HOME}/geography`,
  `${ADMIN_HOME}/realtime`,
  `${ADMIN_HOME}/retention`,
  `${ADMIN_HOME}/usage`,
  `${ADMIN_HOME}/projects`,
  `${ADMIN_HOME}/billing`,
  `${ADMIN_HOME}/sandboxes`,
  `${ADMIN_HOME}/traffic`,
  `${ADMIN_HOME}/funnel`,
  `${ADMIN_HOME}/errors`,
  `${ADMIN_HOME}/sources`,
  `${ADMIN_HOME}/devices`
]
const CRM_PAGES = [CRM_HOME, `${CRM_HOME}/contacts`, `${CRM_HOME}/pipeline`, `${CRM_HOME}/influencers`, `${CRM_HOME}/templates`, `${CRM_HOME}/import`]
const REACHABLE_PATHS = [
  DASHBOARD_PATH,
  '/app/new',
  '/app/links',
  '/app/settings/profile',
  '/app/settings/billing',
  '/app/settings/github',
  '/app/team',
  '/app/studios',
  '/app/hosts',
  ...ADMIN_PAGES,
  ...CRM_PAGES
]

function paramOf(source, name) {
  if (source instanceof URLSearchParams) {
    return source.get(name) ?? ''
  }
  const search = String(source ?? '')
  return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search).get(name) ?? ''
}

function trimTrailing(path) {
  return path.length > 1 ? path.replace(/\/+$/, '') : path
}

function isGatedPath(path) {
  return path === DASHBOARD_PATH || path.startsWith(`${DASHBOARD_PATH}/`) || path === STUDIO_PATH || path.startsWith(`${STUDIO_PATH}/`)
}

function isAppPath(path) {
  return path === DASHBOARD_PATH || path.startsWith(`${DASHBOARD_PATH}/`)
}

export function isRootPath(path) {
  return !path.replace(/\/$/, '')
}

export function returnPathOf(raw) {
  if (typeof raw !== 'string' || !raw || !SAFE_START.test(raw) || CONTROL_CHAR.test(raw)) {
    return null
  }
  const parsed = new URL(raw, PROBE_ORIGIN)
  if (parsed.origin !== PROBE_ORIGIN) {
    return null
  }
  return `${parsed.pathname}${parsed.search}${parsed.hash}`
}

export function loginPathFor(target) {
  const path = typeof target === 'string' ? target : `${target.pathname}${target.search}`
  return `${LOGIN_PATH}?${new URLSearchParams({ [RETURN_PARAM]: path })}`
}

export function signOutDestination(raw) {
  const path = returnPathOf(raw)
  return path ? loginPathFor(path) : LOGIN_PATH
}

export function dashboardGateFor(pathWithQuery) {
  const url = new URL(pathWithQuery, PROBE_ORIGIN)
  if (!isGatedPath(url.pathname)) {
    return null
  }
  return loginPathFor(`${url.pathname}${url.search}`)
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])
const ACCOUNT_HOSTS = new Set(['oh.feega.app', 'feega.app', 'www.feega.app'])
const OAUTH_RETURN = ['code', 'error_description']

export function isLocalCanvas(hostname, path, search = '') {
  const params = new URLSearchParams(search)
  return LOCAL_HOSTS.has(hostname) && path === HOME_PATH && !OAUTH_RETURN.some((key) => params.has(key))
}

export function isEditorHost(hostname, path, search = '') {
  if (path !== HOME_PATH || ACCOUNT_HOSTS.has(hostname)) {
    return false
  }
  const params = new URLSearchParams(search)
  return !OAUTH_RETURN.some((key) => params.has(key))
}

export function rootTarget(search, signedIn) {
  const params = new URLSearchParams(String(search ?? '').replace(/^\?/, ''))
  if (params.has('code') || params.has('error_description')) {
    const suffix = String(search ?? '')
    return `/auth/callback${suffix.startsWith('?') ? suffix : suffix ? `?${suffix}` : ''}`
  }
  return signedIn ? DASHBOARD_PATH : LOGIN_PATH
}

export function projectLocationOf(source) {
  const params = source instanceof URLSearchParams ? source : new URLSearchParams(String(source ?? '').replace(/^\?/, ''))
  const repo = params.get('repo') ?? ''
  if (!REPO.test(repo)) {
    return NEW_PROJECT_PATH
  }
  const kept = new URLSearchParams()
  for (const name of KEPT_PROJECT_PARAMS) {
    const value = params.get(name)
    if (value) {
      kept.set(name, value)
    }
  }
  const query = kept.toString()
  const path = `${PROJECT_PATH}/${repo.replace('/', SLUG_SEPARATOR)}`
  return query ? `${path}?${query}` : path
}

export function isReachableAppPath(pathname) {
  const path = trimTrailing(pathname)
  return (
    REACHABLE_PATHS.includes(path) ||
    PROJECT_PAGE.test(path) ||
    ENV_PAGE.test(path) ||
    SANDBOX_PAGE.test(path) ||
    CONTACT_PATH.test(path) ||
    INFLUENCER_PATH.test(path)
  )
}

export function routeRedirect(path, search = '') {
  if (path === '/open') {
    return projectLocationOf(search)
  }
  if (path === '/app/cloud') {
    return DASHBOARD_PATH
  }
  if (path === '/app/cloud/open') {
    return projectLocationOf(search)
  }
  if (path === '/app/machines') {
    return '/app/hosts'
  }
  if (path === '/app/sites') {
    return '/app/studios'
  }
  if (path === '/app/settings' || path === '/app/settings/') {
    return '/app/settings/profile'
  }
  return null
}

export function loginRedirectTarget({ signedIn, next, inviteError }) {
  if (!signedIn || inviteError) {
    return null
  }
  return returnPathOf(next) ?? DASHBOARD_PATH
}

export function cliCallbackRedirect({ port, state, signedIn, provider }) {
  if (!port || !state) {
    return HOME_PATH
  }
  if (signedIn) {
    return null
  }
  const query = new URLSearchParams({ cli_port: port, cli_state: state })
  if (provider) {
    query.set('provider', provider)
  }
  return `${LOGIN_PATH}?${query}`
}

export function cliDeviceRedirect({ code, signedIn }) {
  if (signedIn) {
    return null
  }
  const path = `/cli/device${code ? `?code=${code}` : ''}`
  return `${LOGIN_PATH}?${RETURN_PARAM}=${encodeURIComponent(path)}`
}

export function authRedirectOf({ path, search = '' }) {
  const params = new URLSearchParams(String(search).replace(/^\?/, ''))
  if (path === '/auth/callback') {
    if (params.has(SIGN_IN_ERROR_PARAM)) {
      const blocked = (params.get('error_description') ?? '').includes(BLOCKED_SIGNUP_MESSAGE)
      return `${LOGIN_PATH}?${SIGN_IN_ERROR_PARAM}=${blocked ? 'blockedDomain' : 'oauth'}`
    }
    if (!params.get('code')) {
      return LOGIN_PATH
    }
    return null
  }
  if (path === '/auth/confirm') {
    if (!params.get('token_hash') || !params.get('type')) {
      return `${LOGIN_PATH}?${SIGN_IN_ERROR_PARAM}=link`
    }
    return null
  }
  if (path === '/auth/reset-password') {
    return null
  }
  return null
}

export function redirectOf({ path, search = '', signedIn, inviteError = '', provider = '' }) {
  if (isRootPath(path)) {
    return rootTarget(search, signedIn)
  }
  if (path === LOGIN_PATH) {
    return loginRedirectTarget({ signedIn, next: paramOf(search, RETURN_PARAM), inviteError: inviteError || inviteErrorOf(search) })
  }
  if (path === '/cli/callback') {
    return cliCallbackRedirect({ port: paramOf(search, 'cli_port'), state: paramOf(search, 'cli_state'), signedIn, provider })
  }
  if (path === '/cli/device') {
    return cliDeviceRedirect({ code: paramOf(search, 'code'), signedIn })
  }
  if (path === '/auth/reset-password' && !signedIn) {
    return `${LOGIN_PATH}?${SIGN_IN_ERROR_PARAM}=link`
  }
  if (!signedIn && (path === '/welcome' || path === '/onboarding' || path.startsWith('/onboarding/'))) {
    return LOGIN_PATH
  }
  if (!signedIn) {
    const gate = dashboardGateFor(`${path}${search}`)
    if (gate) {
      return gate
    }
    if (path === '/oauth/authorize') {
      return loginPathFor(`${path}${search}`)
    }
    return routeRedirect(path, search)
  }
  const staticRedirect = routeRedirect(path, search)
  if (staticRedirect) {
    return staticRedirect
  }
  const editorRedirect = projectEditorRedirect(path)
  if (editorRedirect) {
    return editorRedirect
  }
  if (isAppPath(path) && !isReachableAppPath(path)) {
    return DASHBOARD_PATH
  }
  return null
}

export function billingOutcomeOf(source) {
  const raw = paramOf(source, 'checkout')
  const sessionId = raw === 'success' ? paramOf(source, 'session_id') : ''
  const outcome = raw === 'canceled' ? 'canceled' : sessionId ? 'paid' : ''
  return { outcome, sessionId }
}

export function autoProviderOf(source) {
  const provider = paramOf(source, 'provider')
  return provider === 'google' || provider === 'github' ? provider : ''
}

export function inviteTokenOf(source) {
  return paramOf(source, INVITE_PARAM)
}

export function inviteErrorOf(source) {
  return paramOf(source, INVITE_ERROR_PARAM)
}

export function inviteLandingTarget({ accepted, already, outcome }) {
  if (accepted) {
    return `/app/team?joined=${already ? 'already' : 'new'}`
  }
  const known = ['invalid', 'expired', 'used', 'wrong_email']
  return `${LOGIN_PATH}?${INVITE_ERROR_PARAM}=${known.includes(outcome) ? outcome : 'invalid'}`
}

const ROLE_ACTIONS = {
  view: ['owner', 'admin', 'developer', 'viewer'],
  edit: ['owner', 'admin', 'developer'],
  manageSecrets: ['owner', 'admin'],
  invite: ['owner', 'admin'],
  manageMembers: ['owner', 'admin'],
  rename: ['owner'],
  billing: ['owner', 'admin'],
  transferOwnership: ['owner'],
  leave: ['admin', 'developer', 'content_editor', 'viewer'],
  useStudio: ['owner', 'admin', 'developer', 'content_editor'],
  manageSites: ['owner', 'admin'],
  manageGithub: ['owner', 'admin']
}

export function roleCan(role, action) {
  return Boolean(ROLE_ACTIONS[action]?.includes(role))
}

export function projectEditorRedirect(path) {
  if (!path.startsWith(`${PROJECT_PATH}/`)) {
    return null
  }
  const trimmed = trimTrailing(path)
  const slug = trimmed.slice(PROJECT_PATH.length + 1)
  if (slug === SLUG_SEPARATOR || slug === 'new') {
    return slug === 'new' ? null : DASHBOARD_PATH
  }
  if (!slug || slug.includes('/')) {
    return DASHBOARD_PATH
  }
  return repoOfSlug(slug) ? null : DASHBOARD_PATH
}

export function repoOfSlug(slug) {
  const at = slug.indexOf(SLUG_SEPARATOR)
  const repo = `${slug.slice(0, at)}/${slug.slice(at + SLUG_SEPARATOR.length)}`
  return at > 0 && REPO.test(repo) ? repo : null
}

export function welcomeRedirect({ mode, seen }) {
  return mode === 'first' && seen ? DASHBOARD_PATH : null
}

export function onboardingStepTarget({ needsName, needsOrg, profilePending, next }) {
  const safe = returnPathOf(next) ?? DASHBOARD_PATH
  if (needsName || needsOrg) {
    return `/onboarding?${new URLSearchParams({ [RETURN_PARAM]: safe })}`
  }
  if (profilePending) {
    return `/onboarding/profile?${new URLSearchParams({ [RETURN_PARAM]: safe })}`
  }
  return null
}

export function adminGate({ signedIn, confirmed, admin }) {
  if (!signedIn) {
    return LOGIN_PATH
  }
  return confirmed && admin ? null : 'not_found'
}

const SID = /^[a-z2-7]{10}$/
const PAIR_KEY = /^[A-Za-z0-9_-]{22}$/
const PAIR_TOKEN = /^[A-Za-z0-9_-]{16,128}$/
const PAIR_LOCAL = new Set(['localhost', '127.0.0.1'])

export function parsePairLink(text) {
  try {
    const url = new URL(String(text).trim())
    const local = url.protocol === 'http:' && PAIR_LOCAL.has(url.hostname)
    if (!(url.protocol === 'https:' || local) || url.pathname !== '/pair' || url.search !== '') {
      return null
    }
    const parts = url.hash.replace(/^#/, '').split('.')
    if (parts.length !== 3) {
      return null
    }
    const [hostId, keyPrint, token] = parts
    if (!SID.test(hostId) || !PAIR_KEY.test(keyPrint) || !PAIR_TOKEN.test(token)) {
      return null
    }
    return { hostId, keyPrint, token, origin: url.origin }
  } catch {
    return null
  }
}
