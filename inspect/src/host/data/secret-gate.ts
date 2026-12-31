import { createHash } from 'node:crypto';
import type { Env } from './env-file';

export type SecretAsk = { host: string; names: string[]; key: string };
export type SecretEntries = Record<string, true>;
export type SecretGate = { allowed: (key: string) => boolean; allow: (key: string) => void };

type Store = { read: () => SecretEntries | undefined; write: (value: SecretEntries) => unknown; root: () => string };

const SEPARATOR = '::';
const PLACEHOLDER = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g;
const WEB = /^https?:\/\//i;

export class NeedsSecret extends Error {
  constructor(readonly ask: SecretAsk) {
    super(`Allow sending ${ask.names.join(', ')} to ${ask.host} first`);
  }
}

export const secretNames = (text: string): string[] => [...text.matchAll(PLACEHOLDER)].map(([, name]) => name);

const originOf = (url: string): string | null => (URL.canParse(url) ? new URL(url).origin : null);

const shownHost = (template: string, env: Env): string => {
  const readable = template.replace(PLACEHOLDER, (whole, name: string) => (WEB.test(env.value(name)) ? env.value(name) : whole));

  return URL.canParse(readable) ? new URL(readable).host : readable.split(/[?#]/, 1)[0];
};

export function secretAsk(template: string, names: string[], env: Env, own: string | null = null): SecretAsk | null {
  const origin = originOf(env.fill(template)) ?? '';
  const sent = [...new Set(names)].filter((name) => originOf(env.value(name)) !== origin || !WEB.test(env.value(name))).sort();
  if (!sent.length || (own && origin === originOf(own))) {
    return null;
  }

  return { host: shownHost(template, env), names: sent, key: createHash('sha256').update(JSON.stringify([origin, sent])).digest('hex') };
}

export function storedSecretGate({ read, write, root }: Store): SecretGate {
  const slot = (key: string) => `${root()}${SEPARATOR}${key}`;

  return {
    allowed: (key) => read()?.[slot(key)] === true,
    allow: (key) => void write({ ...read(), [slot(key)]: true })
  };
}

export function memorySecretGate(): SecretGate {
  let kept: SecretEntries | undefined;

  return storedSecretGate({ read: () => kept, write: (value) => void (kept = value), root: () => '' });
}
