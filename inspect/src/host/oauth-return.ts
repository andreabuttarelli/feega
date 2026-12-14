export const EDITOR_OAUTH_PATH = '/oauth';
export const EXTENSION_ID = 'andreabuttarelli.feega';

export type CarriedCookie = { name: string; value: string; path: string };

type Reader = (hostname: string) => Promise<CarriedCookie[] | null>;

let readCookies: Reader = async () => null;
let ready: () => void = () => undefined;
const reloads = new Set<() => void>();

export function setOauthCookies(reader: Reader) {
  readCookies = reader;
}

export function setOauthReady(focus: () => void) {
  ready = focus;
}

export const readOauthCookies = (hostname: string) => readCookies(hostname);

export function onOauthReady(reload: () => void): () => void {
  reloads.add(reload);

  return () => void reloads.delete(reload);
}

export function oauthReady() {
  ready();
  reloads.forEach((reload) => reload());
}

export function editorOauthLink(scheme: string): string | null {
  if (!/^[a-z][a-z0-9-]*$/.test(scheme)) {
    return null;
  }

  return `${scheme}://${EXTENSION_ID}${EDITOR_OAUTH_PATH}`;
}
