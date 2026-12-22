import type { ModeView } from './agent-session';

export const DEFAULT_ID = 'default';

export type Parsed = { family: string; version: number[]; variant: string | null };

export type Parser = (name: string) => Parsed | null;

const versionOf = (text: string): number[] => text.split('.').map(Number);

const FAMILY_THEN_VERSION = /^(\w+) (\d+(?:\.\d+)*)(?: \((.+)\))?$/;
const VERSION_THEN_FAMILY = /^(\d+(?:\.\d+)*) (\w+)$/;

const familyThenVersion: Parser = (name) => {
  const found = FAMILY_THEN_VERSION.exec(name);

  return found ? { family: found[1].toLowerCase(), version: versionOf(found[2]), variant: found[3] ?? null } : null;
};

const versionThenFamily: Parser = (name) => {
  const found = VERSION_THEN_FAMILY.exec(name);

  return found ? { family: found[2].toLowerCase(), version: versionOf(found[1]), variant: null } : null;
};

const PARSERS: Partial<Record<string, Parser>> = {
  claude: familyThenVersion,
  codex: versionThenFamily
};

export const newer = (a: number[], b: number[]): boolean => {
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) {
    const [x, y] = [a[i] ?? 0, b[i] ?? 0];
    if (x !== y) {
      return x > y;
    }
  }

  return false;
};

export const parserOf = (provider: string | null): Parser | undefined => (provider === null ? undefined : PARSERS[provider]);

export const newerModel = (provider: string | null, values: ModeView[], current: string): ModeView | null => {
  const parse = parserOf(provider);
  const now = values.find((value) => value.id === current);
  const was = parse && now ? parse(now.name) : null;
  if (!parse || !was) {
    return null;
  }

  let best: { value: ModeView; version: number[] } | null = null;
  for (const value of values) {
    const found = value.id === DEFAULT_ID ? null : parse(value.name);
    const ahead = found && found.family === was.family && found.variant === was.variant && newer(found.version, best?.version ?? was.version);
    if (found && ahead) {
      best = { value, version: found.version };
    }
  }

  return best?.value ?? null;
};
