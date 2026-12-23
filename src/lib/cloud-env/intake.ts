import { keysToSave, pastedKeys, type Pasted } from './keys';
import type { Var } from './vars';

export enum Refusal {
  NoKeys = 'no_keys',
  NoneUsed = 'none_used',
  NotText = 'not_text',
  TooBig = 'too_big'
}

export type Source = { name: string; text: string };

export type Intake = { ok: true; found: Pasted[]; missing: string[] } | { ok: false; refusal: Refusal };

export const REFUSAL_TEXT: Record<Refusal, string> = {
  [Refusal.NoKeys]: "This doesn't look like a .env file. It holds no KEY=value lines.",
  [Refusal.NoneUsed]: 'This file holds none of the keys this site uses. It may be the wrong .env.',
  [Refusal.NotText]: "This isn't a text file. Pick the file called .env.",
  [Refusal.TooBig]: 'This file is too big to be a .env file.'
};

const MAX_BYTES = 256 * 1024;
const KEY_LINE = /^\s*(?:export\s+)?[A-Za-z_][A-Za-z0-9_]*\s*=/m;
const LOCAL = '.local';
const RANKS: [(name: string) => boolean, number][] = [
  [(name) => name.endsWith(LOCAL), 2],
  [(name) => name !== '.env', 1]
];

const rankOf = (name: string): number => RANKS.find(([matches]) => matches(name))?.[1] ?? 0;

const lowToHigh = (sources: Source[]): Source[] => [...sources].sort((a, b) => rankOf(a.name) - rankOf(b.name));

function refusalOf(sources: Source[]): Refusal | null {
  const joined = sources.map((source) => source.text);
  if (joined.some((text) => text.includes('\u0000'))) {
    return Refusal.NotText;
  }
  if (joined.some((text) => text.length > MAX_BYTES)) {
    return Refusal.TooBig;
  }

  return joined.some((text) => KEY_LINE.test(text)) ? null : Refusal.NoKeys;
}

export function intakeOf(sources: Source[], wanted: string[], needed: string[]): Intake {
  const refusal = refusalOf(sources);
  if (refusal) {
    return { ok: false, refusal };
  }

  const merged = new Map<string, Pasted>();
  for (const source of lowToHigh(sources)) {
    pastedKeys(source.text, wanted).forEach((key) => merged.set(key.name, key));
  }
  if (merged.size === 0) {
    return { ok: false, refusal: Refusal.NoneUsed };
  }

  const first = (key: Pasted) => (needed.includes(key.name) ? 0 : 1);
  const found = [...merged.values()].sort((a, b) => first(a) - first(b) || wanted.indexOf(a.name) - wanted.indexOf(b.name));

  return { ok: true, found, missing: needed.filter((name) => !merged.has(name)) };
}

export const tickedOf = (found: Pasted[], typed: Record<string, string>): Var[] => keysToSave(typed, found);

export const saveLabel = (count: number): string => `Save ${count} ${count === 1 ? 'key' : 'keys'} and start the site`;
