import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export const DEFAULT_INSTANCE = 'https://design.penpot.app';

export enum Standing {
  Official = 'official',
  Confirmed = 'confirmed',
  Unconfirmed = 'unconfirmed',
  Insecure = 'insecure'
}

export type TrustedHosts = { has: (base: string) => boolean; add: (base: string) => void };

const HOSTS_FILE = join('.config', 'feega', 'penpot-hosts.json');
const PRIVATE_FILE = 0o600;
const SECURE_PROTOCOL = 'https:';
const PRIVATE_NAME = /(^|\.)(localhost|local)$/;
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const LOOPBACK_V6 = '[::1]';
const PRIVATE_V6 = /^\[(fc|fd|fe80)/i;
const OCTET_MAX = 255;
const PRIVATE_RANGES: ((octets: number[]) => boolean)[] = [
  ([a]) => a === 10,
  ([a]) => a === 127,
  ([a, b]) => a === 172 && b >= 16 && b <= 31,
  ([a, b]) => a === 192 && b === 168,
  ([a, b]) => a === 169 && b === 254
];

function isPrivateHost(hostname: string): boolean {
  const octets = IPV4.exec(hostname)?.slice(1).map(Number);
  if (octets) {
    return octets.every((octet) => octet <= OCTET_MAX) && PRIVATE_RANGES.some((inRange) => inRange(octets));
  }

  return PRIVATE_NAME.test(hostname) || hostname === LOOPBACK_V6 || PRIVATE_V6.test(hostname);
}

function isSafeTransport(base: string): boolean {
  const url = new URL(base);

  return url.protocol === SECURE_PROTOCOL || isPrivateHost(url.hostname);
}

export function standingOf(base: string, trusted: TrustedHosts): Standing {
  if (!isSafeTransport(base)) {
    return Standing.Insecure;
  }
  if (base === DEFAULT_INSTANCE) {
    return Standing.Official;
  }

  return trusted.has(base) ? Standing.Confirmed : Standing.Unconfirmed;
}

export function memoryTrustedHosts(start: string[] = []): TrustedHosts {
  const hosts = new Set(start);

  return { has: (base) => hosts.has(base), add: (base) => void hosts.add(base) };
}

export const trustedHostsPath = (home: string = homedir()) => join(home, HOSTS_FILE);

function hostsIn(path: string): string[] {
  try {
    const stored: unknown = JSON.parse(readFileSync(path, 'utf8'));

    return Array.isArray(stored) ? stored.filter((host): host is string => typeof host === 'string') : [];
  } catch {
    return [];
  }
}

export function fileTrustedHosts(path: string = trustedHostsPath()): TrustedHosts {
  return {
    has: (base) => hostsIn(path).includes(base),
    add: (base) => {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, JSON.stringify([...new Set([...hostsIn(path), base])], null, 2), { mode: PRIVATE_FILE });
    }
  };
}
