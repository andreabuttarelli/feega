import { isHostPublicKey } from './host-proof';
import { isSid } from './sid';

export const PHONE_LINK_PATH = '/pair';
export const PHONE_LINK_TTL_MS = 120_000;
export const PHONE_QR_SWITCH = 'FEEGA_PHONE_QR';

export type PhoneLink = { hostId: string; hostKey: string; token: string };

const HOST_PARAM = 'h';
const KEY_PARAM = 'k';
const TOKEN_PARAM = 't';
const TOKEN = /^[A-Za-z0-9_-]{32,128}$/;
const LOCAL_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1']);

export const phoneQrOn = (value: string | undefined): boolean => value === '1';

export function phoneLinkOf(web: string, { hostId, hostKey, token }: PhoneLink): string {
  const fragment = new URLSearchParams({ [HOST_PARAM]: hostId, [KEY_PARAM]: hostKey, [TOKEN_PARAM]: token });

  return `${web.replace(/\/+$/, '')}${PHONE_LINK_PATH}#${fragment}`;
}

const secureOrLocal = (url: URL): boolean => url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname));

export function parsePhoneLink(text: string): (PhoneLink & { origin: string }) | null {
  try {
    const url = new URL(text.trim());
    if (!secureOrLocal(url) || url.pathname !== PHONE_LINK_PATH || url.search !== '') {
      return null;
    }

    const fragment = new URLSearchParams(url.hash.replace(/^#/, ''));
    const hostId = fragment.get(HOST_PARAM);
    const hostKey = fragment.get(KEY_PARAM);
    const token = fragment.get(TOKEN_PARAM);
    if (!isSid(hostId) || !isHostPublicKey(hostKey) || !token || !TOKEN.test(token)) {
      return null;
    }

    return { hostId, hostKey, token, origin: url.origin };
  } catch {
    return null;
  }
}
