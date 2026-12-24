import { Kind } from './import-kinds';

type NameRule = { prefix: string; groups: readonly string[] };

const NAME_RULES: Record<Kind, NameRule> = {
  [Kind.Color]: { prefix: '--color-', groups: ['color', 'colors', 'colour', 'colours'] },
  [Kind.Font]: { prefix: '--font-', groups: ['font', 'fonts', 'typography'] },
  [Kind.Size]: { prefix: '--text-', groups: ['text', 'size', 'sizes', 'font-size'] },
  [Kind.Radius]: { prefix: '--radius-', groups: ['radius', 'radii', 'border-radius'] },
  [Kind.Spacing]: { prefix: '--spacing-', groups: ['spacing', 'space', 'spaces'] },
  [Kind.Shadow]: { prefix: '--shadow-', groups: ['shadow', 'shadows', 'effect', 'effects'] }
};

const NOT_NAME = /[^a-z0-9]+/g;
const EDGE_DASH = /^-+|-+$/g;

const slugOf = (text: string) => text.toLowerCase().replace(NOT_NAME, '-').replace(EDGE_DASH, '');

export function projectNameOf(kind: Kind, designName: string): string {
  const { prefix, groups } = NAME_RULES[kind];
  const parts = designName.split('/').map(slugOf).filter(Boolean);
  const rest = parts.length > 1 && groups.includes(parts[0]) ? parts.slice(1) : parts;

  return prefix + rest.join('-');
}

const KIND_OF_NAME: [RegExp, Kind][] = [
  [/radius|radii|corner/i, Kind.Radius],
  [/spac|gap|margin|padding/i, Kind.Spacing],
  [/size|text|font/i, Kind.Size]
];

export const kindOfName = (name: string): Kind | null => KIND_OF_NAME.find(([pattern]) => pattern.test(name))?.[1] ?? null;
