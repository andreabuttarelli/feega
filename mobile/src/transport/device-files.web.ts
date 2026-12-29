import { b64url, fromB64url } from '../seal/seal';
import type { Files } from './vault';

const ROOT = 'feega.chats/';

const forget = (prefix: string): void => Object.keys(globalThis.localStorage ?? {}).filter((key) => key.startsWith(prefix)).forEach((key) => globalThis.localStorage.removeItem(key));

export function deviceFiles(computer: string): Files {
  const dir = `${ROOT}${encodeURIComponent(computer)}/`;

  return {
    read: async (name) => fromB64url(globalThis.localStorage?.getItem(dir + name) ?? '') || null,
    write: async (name, bytes) => globalThis.localStorage?.setItem(dir + name, b64url(bytes)),
    remove: async (name) => globalThis.localStorage?.removeItem(dir + name),
    clear: async () => forget(dir)
  };
}

export const clearDeviceFiles = async (): Promise<void> => forget(ROOT);
