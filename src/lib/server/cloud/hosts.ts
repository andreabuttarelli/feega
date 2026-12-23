import { env } from '$env/dynamic/private';

const DEFAULT_ORIGIN_TEMPLATE = 'http://{sid}.localhost:8787';
const AUTH_PATH = '/__feega/auth';
const SID_PLACEHOLDER = '{sid}';

export function visitorOrigin(sid: string): string {
  return (env.SESSION_ORIGIN_TEMPLATE || DEFAULT_ORIGIN_TEMPLATE).replace(SID_PLACEHOLDER, sid);
}

export function visitorAuthUrl(sid: string, token: string, next: string): string {
  const query = new URLSearchParams({ token, next });

  return `${visitorOrigin(sid)}${AUTH_PATH}?${query}`;
}

const REGEX_SPECIALS = /[.*+?^${}()|[\]\\]/g;
const ANY_SID = '[a-z0-9-]+';

export function isVisitorOrigin(origin: string): boolean {
  const template = env.SESSION_ORIGIN_TEMPLATE || DEFAULT_ORIGIN_TEMPLATE;
  const pattern = template.split(SID_PLACEHOLDER).map((part) => part.replace(REGEX_SPECIALS, '\\$&')).join(ANY_SID);

  return new RegExp(`^${pattern}$`).test(origin);
}
