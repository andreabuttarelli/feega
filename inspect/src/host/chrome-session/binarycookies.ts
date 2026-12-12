import { hostMatches, type HostFilter } from './host-match';
import type { Cookie } from './cookies';

const MAGIC = 'cook';
const PAGE_HEADER = 0x100;
const SAFARI_EPOCH_OFFSET_SECONDS = 978307200;
const URL_AT = 16;
const NAME_AT = 20;
const PATH_AT = 24;
const VALUE_AT = 28;
const EXPIRY_AT = 44;

const textAt = (bytes: Buffer, from: number): string => {
  const end = bytes.indexOf(0, from);

  return bytes.toString('utf8', from, end < 0 ? bytes.length : end);
};

function cookieAt(page: Buffer, start: number, filter: HostFilter, nowSeconds: number): Cookie[] {
  const host = textAt(page, start + page.readUInt32LE(start + URL_AT));
  const expires = page.readDoubleLE(start + EXPIRY_AT) + SAFARI_EPOCH_OFFSET_SECONDS;
  if (!hostMatches(host, filter) || expires <= nowSeconds) {
    return [];
  }

  return [{ name: textAt(page, start + page.readUInt32LE(start + NAME_AT)), value: textAt(page, start + page.readUInt32LE(start + VALUE_AT)), path: textAt(page, start + page.readUInt32LE(start + PATH_AT)) }];
}

function pageCookies(page: Buffer, filter: HostFilter, nowSeconds: number): Cookie[] {
  if (page.readUInt32BE(0) !== PAGE_HEADER) {
    return [];
  }
  const count = page.readUInt32LE(4);

  return Array.from({ length: count }, (_, i) => cookieAt(page, page.readUInt32LE(8 + i * 4), filter, nowSeconds)).flat();
}

export function safariCookies(file: Buffer, filter: HostFilter, nowSeconds = Date.now() / 1000): Cookie[] {
  if (file.length < 8 || file.toString('latin1', 0, MAGIC.length) !== MAGIC) {
    return [];
  }
  const pages = file.readUInt32BE(4);
  let at = 8 + pages * 4;

  return Array.from({ length: pages }, (_, i) => {
    const size = file.readUInt32BE(8 + i * 4);
    const page = file.subarray(at, at + size);
    at += size;

    return pageCookies(page, filter, nowSeconds);
  }).flat();
}
