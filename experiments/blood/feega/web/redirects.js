const SITE = 'https://www.feega.app'
const APP = 'https://oh.feega.app'
const MARKETING = 'https://feega.app'

const HOSTS_TO_PUBLIC_SITE = new Set(['dalnulla.com', 'www.dalnulla.com', 'r.feega.app'])
const OLD_LOCALES = ['it', 'es', 'pt', 'de', 'fr']
const STYLES_HUB = `${SITE}/ai-video-styles`
const HOME = `${SITE}/`

const TARGET_BY_OLD_PATH = {
  '/': HOME,
  '/tools/ai-video-upscaler': `${SITE}/ai-video-upscaler`,
  '/docs/upscaler-nodes': `${SITE}/ai-video-upscaler`,
  '/tools/3d-animation-maker': `${SITE}/3d-animation-maker`,
  '/tools/claymation-ai-generator': `${SITE}/claymation-ai`,
  '/tools/spotify-canvas-maker': `${SITE}/spotify-canvas-maker`,
  '/tools/ai-commercial-maker': `${SITE}/ai-commercial-maker`,
  '/tools/paper-cutout-animation': `${SITE}/paper-cutout-animation`,
  '/tools/80s-retro-video-maker': `${SITE}/80s-retro-video`,
  '/tools/anime-video-generator': `${SITE}/anime-video-generator`,
  '/tools/text-to-video': `${SITE}/ai-video-generator`,
  '/tools/image-to-video': `${SITE}/ai-video-generator`,
  '/tools/realistic-ai-video': `${SITE}/ai-video-generator`,
  '/tools/ai-video-generator-for-social-media': `${SITE}/ai-video-generator`,
  '/sign-in': `${APP}/login`,
  '/pricing': HOME,
  '/privacy': `${SITE}/privacy`,
  '/terms': `${SITE}/terms`,
  '/cookie-policy': `${SITE}/cookies`
}

const TARGET_BY_OLD_PREFIX = [
  ['/tools/', STYLES_HUB],
  ['/docs', `${SITE}/ai-node-editor`],
  ['/app/', `${APP}/`]
]

const LANDING_PATHS = new Set([
  '/changelog',
  '/ai-video-upscaler',
  '/ai-video-generator',
  '/ai-video-styles',
  '/claymation-ai',
  '/3d-animation-maker',
  '/ai-commercial-maker',
  '/paper-cutout-animation',
  '/80s-retro-video',
  '/anime-video-generator',
  '/spotify-canvas-maker',
  '/ai-node-editor',
  '/terms',
  '/acceptable-use',
  '/privacy',
  '/cookies',
  '/refunds',
  '/ai-transparency',
  '/dpa',
  '/subprocessors',
  '/legal-notice'
])

function withoutLocale(path) {
  const [, first, ...tail] = path.split('/')
  if (!OLD_LOCALES.includes(first)) {
    return path
  }
  return `/${tail.join('/')}`
}

function normalize(path) {
  const lower = path.toLowerCase()
  return lower.length > 1 && lower.endsWith('/') ? lower.slice(0, -1) : lower
}

function targetFor(pathname) {
  const rest = withoutLocale(normalize(pathname))
  if (Object.hasOwn(TARGET_BY_OLD_PATH, rest)) {
    return TARGET_BY_OLD_PATH[rest]
  }
  const prefixed = TARGET_BY_OLD_PREFIX.find(([prefix]) => rest.startsWith(prefix))
  return prefixed ? prefixed[1] : HOME
}

export function legacyHostRedirect(host, pathname, search = '') {
  if (!HOSTS_TO_PUBLIC_SITE.has(String(host ?? '').toLowerCase().split(':')[0])) {
    return null
  }
  return `${targetFor(pathname)}${search}`
}

export function marketingRedirect(pathname, search = '') {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname
  if (!LANDING_PATHS.has(path)) {
    return null
  }
  return `${MARKETING}${path}${search}`
}

const OPEN_PATHS = {
  '/app/cloud': [303, () => '/app'],
  '/app/machines': [308, () => '/app/hosts'],
  '/app/sites': [308, () => '/app/studios'],
  '/app/settings': [303, () => '/app/settings/profile']
}

export function routeRedirect(pathname, search, projectLocationOf) {
  if (pathname === '/open' || pathname === '/app/cloud/open') {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
    return [pathname === '/open' ? 307 : 303, projectLocationOf(params)]
  }
  if (pathname === '/app/settings/') {
    return [303, '/app/settings/profile']
  }
  const entry = OPEN_PATHS[pathname]
  return entry ? [entry[0], entry[1]()] : null
}

export const ROBOTS_BODY = 'User-agent: *\nDisallow: /\n'

export const AASA_BODY = JSON.stringify({
  applinks: { details: [{ appIDs: ['MYXSR852F6.app.feega.mobile'], components: [{ '/': '/pair' }] }] }
})

export const OPEN_CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type, accept, mcp-protocol-version, mcp-session-id, last-event-id',
  'access-control-expose-headers': 'www-authenticate, mcp-session-id'
}

export function oauthAuthorizationServerMetadata(origin) {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/oauth/token`,
    registration_endpoint: `${origin}/oauth/register`,
    revocation_endpoint: `${origin}/oauth/revoke`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: ['mcp']
  }
}

export function protectedResourceMetadata(origin) {
  return {
    resource: `${origin}/mcp`,
    authorization_servers: [origin],
    bearer_methods_supported: ['header'],
    scopes_supported: ['mcp'],
    resource_name: 'Feega'
  }
}
