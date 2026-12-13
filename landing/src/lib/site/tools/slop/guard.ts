import { isIP } from 'node:net';

export enum Refusal {
  BadUrl = 'bad-url',
  BadScheme = 'bad-scheme',
  Credentials = 'credentials',
  BadPort = 'bad-port',
  PrivateAddress = 'private-address',
  Unresolvable = 'unresolvable',
  TooManyRedirects = 'too-many-redirects',
  TooLarge = 'too-large',
  Timeout = 'timeout',
  NotHtml = 'not-html',
  BadStatus = 'bad-status',
  Unreachable = 'unreachable'
}

export class CheckError extends Error {
  constructor(
    readonly refusal: Refusal,
    message: string
  ) {
    super(message);
  }
}

export type Resolver = (host: string) => Promise<string[]>;

export type GuardOptions = { readonly allowPrivate?: boolean };

const ALLOWED_PORTS = new Set(['', '80', '443', '8080', '8443']);
const SCHEME_PREFIX = /^[a-z][a-z0-9+.-]*:(?!\d+(?:\/|$))/i;
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
const LOCAL_SUFFIXES = ['.localhost', '.local', '.internal', '.localdomain', '.home.arpa'];

export function assertWebUrl(url: URL, options: GuardOptions = {}): void {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new CheckError(Refusal.BadScheme, 'Only http and https addresses can be checked.');
  }

  if (url.username || url.password) {
    throw new CheckError(Refusal.Credentials, 'Remove the username and password from the address.');
  }

  if (!options.allowPrivate && !ALLOWED_PORTS.has(url.port)) {
    throw new CheckError(Refusal.BadPort, 'Only ports 80, 443, 8080 and 8443 can be checked.');
  }

  if (!url.hostname) {
    throw new CheckError(Refusal.BadUrl, 'That does not look like a web address.');
  }
}

export function parseTarget(raw: string, options: GuardOptions = {}): URL {
  const typed = raw.trim();

  if (!typed) {
    throw new CheckError(Refusal.BadUrl, 'Type a web address.');
  }

  if (!HAS_SCHEME.test(typed) && SCHEME_PREFIX.test(typed)) {
    throw new CheckError(Refusal.BadScheme, 'Only http and https addresses can be checked.');
  }

  let url: URL;
  try {
    url = new URL(HAS_SCHEME.test(typed) ? typed : `https://${typed}`);
  } catch {
    throw new CheckError(Refusal.BadUrl, 'That does not look like a web address.');
  }

  assertWebUrl(url, options);

  return url;
}

const octets = (ip: string): number[] => ip.split('.').map(Number);

type V4Range = readonly [prefix: readonly number[], bits: number];

const BLOCKED_V4: readonly V4Range[] = [
  [[0, 0, 0, 0], 8],
  [[10, 0, 0, 0], 8],
  [[100, 64, 0, 0], 10],
  [[127, 0, 0, 0], 8],
  [[169, 254, 0, 0], 16],
  [[172, 16, 0, 0], 12],
  [[192, 0, 0, 0], 24],
  [[192, 0, 2, 0], 24],
  [[192, 168, 0, 0], 16],
  [[198, 18, 0, 0], 15],
  [[198, 51, 100, 0], 24],
  [[203, 0, 113, 0], 24],
  [[224, 0, 0, 0], 4],
  [[240, 0, 0, 0], 4]
];

const toNumber = ([a, b, c, d]: readonly number[]) => ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;

const inRange = (ip: readonly number[], [prefix, bits]: V4Range): boolean => {
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;

  return (toNumber(ip) & mask) === (toNumber(prefix) & mask);
};

const blockedV4 = (ip: string): boolean => BLOCKED_V4.some((range) => inRange(octets(ip), range));

const V6_GROUPS = 8;

function v6Groups(ip: string): number[] | null {
  const bare = ip.split('%')[0].toLowerCase();
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(bare);
  let text = bare;

  if (tail) {
    const [a, b, c, d] = octets(tail[1]);
    text = bare.slice(0, tail.index) + `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }

  const [head, rest, extra] = text.split('::');
  if (extra !== undefined) {
    return null;
  }

  const left = head ? head.split(':') : [];
  const right = rest === undefined ? [] : rest ? rest.split(':') : [];
  const fill = rest === undefined ? 0 : V6_GROUPS - left.length - right.length;

  if (fill < 0 || (rest === undefined && left.length !== V6_GROUPS)) {
    return null;
  }

  const groups = [...left, ...Array(fill).fill('0'), ...right].map((g) => parseInt(g, 16));

  return groups.length === V6_GROUPS && groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff) ? groups : null;
}

const embeddedV4 = (hi: number, lo: number) => `${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`;

const FIRST_GROUP_ULA = 0xfe00;
const ULA = 0xfc00;
const LINK_LOCAL_MASK = 0xffc0;
const LINK_LOCAL = 0xfe80;
const SITE_LOCAL = 0xfec0;
const MULTICAST_MASK = 0xff00;
const MULTICAST = 0xff00;

function blockedV6(ip: string): boolean {
  const g = v6Groups(ip);
  if (!g) {
    return true;
  }

  const [first, second] = g;
  const allZeroUntil = (n: number) => g.slice(0, n).every((x) => x === 0);

  if (allZeroUntil(7) && g[7] <= 1) {
    return true;
  }

  if (allZeroUntil(5) && g[5] === 0xffff) {
    return blockedV4(embeddedV4(g[6], g[7]));
  }

  if (first === 0x64 && second === 0xff9b) {
    return blockedV4(embeddedV4(g[6], g[7]));
  }

  if (first === 0x2002) {
    return blockedV4(embeddedV4(g[1], g[2]));
  }

  if (first === 0x2001 && second === 0x0db8) {
    return true;
  }

  return (first & FIRST_GROUP_ULA) === ULA || (first & LINK_LOCAL_MASK) === LINK_LOCAL || (first & LINK_LOCAL_MASK) === SITE_LOCAL || (first & MULTICAST_MASK) === MULTICAST;
}

export function isBlockedIp(ip: string): boolean {
  const family = isIP(ip.split('%')[0]);

  if (family === 4) {
    return blockedV4(ip);
  }

  return family === 6 ? blockedV6(ip) : true;
}

const bareHost = (url: URL) => url.hostname.replace(/^\[|\]$/g, '');

export async function assertPublic(url: URL, resolve: Resolver, options: GuardOptions = {}): Promise<void> {
  if (options.allowPrivate) {
    return;
  }

  const host = bareHost(url);
  const privateError = new CheckError(Refusal.PrivateAddress, 'That address points to a private network, so it cannot be checked.');

  if (isIP(host)) {
    if (isBlockedIp(host)) {
      throw privateError;
    }
    return;
  }

  if (host === 'localhost' || LOCAL_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    throw privateError;
  }

  const addresses = await resolve(host).catch(() => [] as string[]);

  if (addresses.length === 0) {
    throw new CheckError(Refusal.Unresolvable, 'That host does not resolve. Check the spelling.');
  }

  if (addresses.some(isBlockedIp)) {
    throw privateError;
  }
}

type Found = { address: string; family: number };
type LookupAll = (host: string, done: (error: Error | null, found: Found[]) => void) => void;
type LookupOptions = { all?: boolean };
type LookupDone = (error: Error | null, address?: string | Found[], family?: number) => void;

export const createGuardedLookup =
  (lookupAll: LookupAll) =>
  (host: string, options: LookupOptions, done: LookupDone): void => {
    lookupAll(host, (error, found) => {
      if (error) {
        done(error);
        return;
      }

      if (found.some((f) => isBlockedIp(f.address))) {
        done(new CheckError(Refusal.PrivateAddress, 'That address points to a private network, so it cannot be checked.'));
        return;
      }

      if (options.all) {
        done(null, found);
        return;
      }

      done(null, found[0].address, found[0].family);
    });
  };
