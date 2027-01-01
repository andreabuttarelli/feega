const NO_CONTENT = 204;
const PREFLIGHT_MAX_AGE_S = 600;

const NATIVE_ORIGINS: ReadonlySet<string> = new Set(['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost', 'capacitor://localhost', 'https://localhost']);

const ALLOWED_METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
const ALLOWED_HEADERS = 'authorization, content-type, x-feega-project';

const LANDING_ORIGINS: readonly string[] = ['https://www.feega.app', 'https://feega.app'];

const PUBLIC_ENDPOINT_ORIGINS: Readonly<Record<string, readonly string[]>> = {
  '/api/v1/updates/subscribe': LANDING_ORIGINS,
};

const PUBLIC_METHODS = 'POST, OPTIONS';
const PUBLIC_HEADERS = 'content-type';

function isPublicOrigin(request: Request, origin: string): boolean {
  return PUBLIC_ENDPOINT_ORIGINS[new URL(request.url).pathname]?.includes(origin) ?? false;
}

function allowedOrigin(request: Request, extra: readonly string[]): string | null {
  const origin = request.headers.get('origin');
  if (!origin) {
    return null;
  }
  return NATIVE_ORIGINS.has(origin) || extra.includes(origin) || isPublicOrigin(request, origin) ? origin : null;
}

function corsHeaders(request: Request, origin: string): Record<string, string> {
  const isPublic = isPublicOrigin(request, origin);
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': isPublic ? PUBLIC_METHODS : ALLOWED_METHODS,
    'access-control-allow-headers': isPublic ? PUBLIC_HEADERS : ALLOWED_HEADERS,
    vary: 'Origin',
  };
}

export function corsPreflight(request: Request, extra: readonly string[]): Response | null {
  const origin = request.method === 'OPTIONS' ? allowedOrigin(request, extra) : null;
  if (!origin) {
    return null;
  }
  return new Response(null, { status: NO_CONTENT, headers: { ...corsHeaders(request, origin), 'access-control-max-age': String(PREFLIGHT_MAX_AGE_S) } });
}

export function withCors(request: Request, response: Response, extra: readonly string[]): Response {
  const origin = allowedOrigin(request, extra);
  if (!origin) {
    return response;
  }
  const answer = new Response(response.body, response);
  for (const [name, value] of Object.entries(corsHeaders(request, origin))) {
    answer.headers.set(name, value);
  }
  return answer;
}

export function extraOrigins(raw: string | undefined): string[] {
  return (raw ?? '').split(',').map((origin) => origin.trim()).filter(Boolean);
}

const DEFAULT_MOBILE_WEB_ORIGINS: readonly string[] = ['http://localhost:8099', 'http://localhost:8081'];

export function mobileWebOrigins(raw: string | undefined): string[] {
  const named = extraOrigins(raw);

  return named.length ? named : [...DEFAULT_MOBILE_WEB_ORIGINS];
}
