export enum TokenKind {
  Color = 'color',
  Font = 'font',
  Size = 'size',
  Radius = 'radius',
  Spacing = 'spacing',
  Shadow = 'shadow'
}

type NameRule = { prefix: string; groups: readonly string[] };

const NAME_RULES: Record<TokenKind, NameRule> = {
  [TokenKind.Color]: { prefix: '--color-', groups: ['color', 'colors', 'colour', 'colours'] },
  [TokenKind.Font]: { prefix: '--font-', groups: ['font', 'fonts', 'typography'] },
  [TokenKind.Size]: { prefix: '--text-', groups: ['text', 'size', 'sizes', 'font-size'] },
  [TokenKind.Radius]: { prefix: '--radius-', groups: ['radius', 'radii', 'border-radius'] },
  [TokenKind.Spacing]: { prefix: '--spacing-', groups: ['spacing', 'space', 'spaces'] },
  [TokenKind.Shadow]: { prefix: '--shadow-', groups: ['shadow', 'shadows', 'effect', 'effects'] }
};

const NOT_NAME = /[^a-z0-9]+/g;
const EDGE_DASH = /^-+|-+$/g;

const slugOf = (text: string) => text.toLowerCase().replace(NOT_NAME, '-').replace(EDGE_DASH, '');

export function projectNameOf(kind: TokenKind, figmaName: string): string {
  const { prefix, groups } = NAME_RULES[kind];
  const parts = figmaName.split('/').map(slugOf).filter(Boolean);
  const rest = parts.length > 1 && groups.includes(parts[0]) ? parts.slice(1) : parts;

  return prefix + rest.join('-');
}
