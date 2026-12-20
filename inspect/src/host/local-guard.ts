export const ALLOWED_HOSTS_ENV = 'FEEGA_ALLOWED_HOSTS';

const LOOPBACK_NAMES = ['localhost', '127.0.0.1', '[::1]'];
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export type GuardedRequest = { method?: string; upgrade: boolean; headers: { host?: string; origin?: string } };

const namedHosts = (env: NodeJS.ProcessEnv): string[] =>
  (env[ALLOWED_HOSTS_ENV] ?? '')
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);

const ownHosts = (port: number): string[] => LOOPBACK_NAMES.map((name) => `${name}:${port}`);

const hostAllowed = (host: string | undefined, port: number, env: NodeJS.ProcessEnv): boolean => {
  const known = (host ?? '').toLowerCase();

  return known !== '' && [...ownHosts(port), ...namedHosts(env)].includes(known);
};

const originAllowed = (origin: string, port: number, env: NodeJS.ProcessEnv): boolean => {
  if (!URL.canParse(origin)) {
    return false;
  }

  const { protocol, host } = new URL(origin);

  return protocol === 'http:' && hostAllowed(host, port, env);
};

const changesState = (request: GuardedRequest): boolean => request.upgrade || !SAFE_METHODS.has((request.method ?? 'GET').toUpperCase());

export function rejectsRequest(request: GuardedRequest, port: number, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!hostAllowed(request.headers.host, port, env)) {
    return true;
  }

  const { origin } = request.headers;

  return changesState(request) && origin !== undefined && !originAllowed(origin, port, env);
}
