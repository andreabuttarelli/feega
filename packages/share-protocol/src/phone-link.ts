import { b64url } from './host-proof';
import { isSid } from './sid';

export const PHONE_LINK_PATH = '/pair';
export const PHONE_LINK_TTL_MS = 120_000;
export const PHONE_QR_SWITCH = 'FEEGA_PHONE_QR';
const PHONE_QR_OFF = '0';
export const IPHONE_APP_LINK = 'https://www.feega.app/download/mobile/apple';

export type PhoneLink = { hostId: string; keyPrint: string; token: string };

const SEPARATOR = '.';
const KEY_PRINT_BYTES = 16;
const KEY_PRINT = /^[A-Za-z0-9_-]{22}$/;
const TOKEN = /^[A-Za-z0-9_-]{16,128}$/;
const LOCAL_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1']);
const encoder = new TextEncoder();

export const phoneQrOn = (value: string | undefined): boolean => value !== PHONE_QR_OFF;

export const keyPrintOf = (hostKey: string, sha256: (data: Uint8Array) => Uint8Array): string => b64url(sha256(encoder.encode(hostKey)).subarray(0, KEY_PRINT_BYTES));

export const phonePageOf = (web: string): string => `${web.replace(/\/+$/, '')}${PHONE_LINK_PATH}`;

export function phoneLinkOf(web: string, { hostId, keyPrint, token }: PhoneLink): string {
  return `${phonePageOf(web)}#${[hostId, keyPrint, token].join(SEPARATOR)}`;
}

const secureOrLocal = (url: URL): boolean => url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname));

export function parsePhoneLink(text: string): (PhoneLink & { origin: string }) | null {
  try {
    const url = new URL(text.trim());
    if (!secureOrLocal(url) || url.pathname !== PHONE_LINK_PATH || url.search !== '') {
      return null;
    }

    const [hostId, keyPrint, token, ...extra] = url.hash.replace(/^#/, '').split(SEPARATOR);
    if (extra.length || !isSid(hostId) || !KEY_PRINT.test(keyPrint ?? '') || !TOKEN.test(token ?? '')) {
      return null;
    }

    return { hostId, keyPrint, token, origin: url.origin };
  } catch {
    return null;
  }
}
