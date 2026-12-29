import { sha1 } from '@noble/hashes/legacy.js';
import { bytesToHex, concatBytes, utf8ToBytes } from '@noble/hashes/utils.js';

const DATA_URL = /^data:[\w/+.-]+;base64,(.*)$/s;
const CHUNK = 0x8000;

export const shaOfBytes = (bytes: Uint8Array): string => bytesToHex(sha1(concatBytes(utf8ToBytes(`blob ${bytes.length}\0`), bytes)));

export const bytesOfText = (text: string): Uint8Array => utf8ToBytes(text);

export const base64OfDataUrl = (url: string): string | null => DATA_URL.exec(url)?.[1] ?? null;

export const bytesOfBase64 = (base64: string): Uint8Array => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));

export function base64Of(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let at = 0; at < bytes.length; at += CHUNK) {
    parts.push(String.fromCharCode(...bytes.subarray(at, at + CHUNK)));
  }

  return btoa(parts.join(''));
}
