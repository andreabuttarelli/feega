import { ConfigCategory, type Config, type Option } from '../transport/types';

const SHORT_LIST = 5;
const DEFAULT_ID = 'default';

type Parsed = { family: string; version: number[]; variant: string | null };

type Parser = (name: string) => Parsed | null;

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

const PARSERS: Record<string, Parser> = { claude: familyThenVersion, codex: versionThenFamily };

const newer = (a: number[], b: number[]): boolean => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const [x, y] = [a[i] ?? 0, b[i] ?? 0];
    if (x !== y) {
      return x > y;
    }
  }

  return false;
};

export type Highlighted = { shown: Option[]; more: Option[] };

const whole = (values: Option[]): Highlighted => ({ shown: values, more: [] });

export const highlightModels = (provider: string | null, values: Option[], current: string): Highlighted => {
  const parse = provider === null ? undefined : PARSERS[provider];
  if (!parse || values.length <= SHORT_LIST) {
    return whole(values);
  }

  const parsed = new Map<string, Parsed>();
  for (const value of values) {
    const found = value.id === DEFAULT_ID ? null : parse(value.name);
    if (value.id !== DEFAULT_ID && !found) {
      return whole(values);
    }

    found && parsed.set(value.id, found);
  }

  const newest = new Map<string, Option>();
  for (const value of values) {
    const found = parsed.get(value.id);
    const best = found && newest.get(found.family);
    if (found && found.variant === null && (!best || newer(found.version, parsed.get(best.id)!.version))) {
      newest.set(found.family, value);
    }
  }

  const picked = new Set([...newest.values()].map((value) => value.id).concat(current));
  const repeats = (value: Option) => values.some((other) => picked.has(other.id) && other.id !== DEFAULT_ID && value.description !== '' && other.name.toLowerCase().startsWith(value.description.toLowerCase()));
  const standard = values.find((value) => value.id === DEFAULT_ID);
  standard && !repeats(standard) && picked.add(standard.id);

  return { shown: values.filter((value) => picked.has(value.id)), more: values.filter((value) => !picked.has(value.id)) };
};

export const creditsOf = (credits: number): string => (credits === 0 ? 'Free' : `~${credits} ${credits === 1 ? 'credit' : 'credits'}`);

export type Group = { label: string | null; values: Option[] };

const byMaker = (values: Option[]): Group[] =>
  values.reduce<Group[]>((groups, value) => {
    const label = value.group ?? null;
    const last = groups.at(-1);
    last && last.label === label ? last.values.push(value) : groups.push({ label, values: [value] });

    return groups;
  }, []);

const POPULAR = 'Popular';

export const groupsOf = (values: Option[]): Group[] => {
  const popular = values.filter((value) => value.popular !== undefined).sort((a, b) => a.popular! - b.popular!);

  return [...(popular.length ? [{ label: POPULAR, values: popular }] : []), ...byMaker(values.filter((value) => value.popular === undefined))];
};

const pickerOf = (configs: Config[], category: ConfigCategory): Config | undefined => configs.find((config) => config.category === category);

export const modelOf = (configs: Config[]): Config | undefined => pickerOf(configs, ConfigCategory.Model);

export const effortOf = (configs: Config[]): Config | undefined => pickerOf(configs, ConfigCategory.Effort);

const nameOf = (config: Config | undefined): string | null => (config ? (config.values.find((value) => value.id === config.current)?.name ?? config.current) : null);

export const chipOf = (configs: Config[]): { model: string | null; effort: string | null } => ({ model: nameOf(modelOf(configs)), effort: nameOf(effortOf(configs)) });
