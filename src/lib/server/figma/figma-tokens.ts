import { TokenKind, projectNameOf } from './token-names';

export type FigmaToken = { name: string; kind: TokenKind; value: string; mode?: string };

type Json = Record<string, unknown>;

const FILE_LINK = /^https:\/\/(?:www\.)?figma\.com\/(?:design|file|proto|board)\/([A-Za-z0-9]+)/;
const BARE_KEY = /^[A-Za-z0-9]{6,}$/;

export function fileKeyOf(input: string): string | null {
  const text = input.trim();

  return FILE_LINK.exec(text)?.[1] ?? (BARE_KEY.test(text) ? text : null);
}

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

function parsed(data: unknown): Json | null {
  if (typeof data === 'string') {
    try {
      return parsed(JSON.parse(data));
    } catch {
      return null;
    }
  }

  return isObject(data) ? data : null;
}

const HEX_DIGITS = 2;
const BYTE = 255;

const hex = (channel: number) => Math.round(channel * BYTE).toString(16).padStart(HEX_DIGITS, '0');

const OPAQUE = 1;

function colourOf(value: unknown): string | null {
  if (typeof value === 'string') {
    return value.trim().toLowerCase();
  }
  if (!isObject(value) || typeof value.r !== 'number' || typeof value.g !== 'number' || typeof value.b !== 'number') {
    return null;
  }
  const alpha = typeof value.a === 'number' ? value.a : OPAQUE;
  if (alpha < OPAQUE) {
    return `rgba(${Math.round(value.r * BYTE)}, ${Math.round(value.g * BYTE)}, ${Math.round(value.b * BYTE)}, ${alpha})`;
  }

  return `#${hex(value.r)}${hex(value.g)}${hex(value.b)}`;
}

const px = (value: unknown): string | null => (typeof value === 'number' ? `${value}px` : typeof value === 'string' && value.trim() ? value.trim() : null);

const CORNERS = ['top_left', 'top_right', 'bottom_right', 'bottom_left'] as const;

function radiusOf(value: unknown): string | null {
  if (!isObject(value)) {
    return px(value);
  }
  const corners = CORNERS.map((corner) => px(value[corner]));
  if (corners.includes(null)) {
    return null;
  }

  return new Set(corners).size === 1 ? corners[0] : corners.join(' ');
}

const HEX_COLOUR = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/;

function withOpacity(colour: string | null, opacity: unknown): string | null {
  const channels = colour === null ? null : HEX_COLOUR.exec(colour);
  if (!channels || typeof opacity !== 'number' || opacity >= OPAQUE) {
    return colour;
  }
  const [r, g, b] = channels.slice(1).map((pair) => parseInt(pair, 16));

  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

type Entry = { name: string; value: unknown; row: Json };

function entriesOf(section: unknown): Entry[] {
  if (Array.isArray(section)) {
    return section.filter(isObject).flatMap((row) => (typeof row.name === 'string' ? [{ name: row.name, value: row.value, row }] : []));
  }

  return isObject(section) ? Object.entries(section).map(([name, value]) => ({ name, value, row: isObject(value) ? value : {} })) : [];
}

const INNER_SHADOW = 'INNER_SHADOW';

function layerOf(layer: Json): string | null {
  const colour = colourOf(layer.color);
  const offset = isObject(layer.offset) ? layer.offset : {};
  if (colour === null || layer.visible === false) {
    return null;
  }
  const inset = layer.type === INNER_SHADOW ? 'inset ' : '';

  return `${inset}${px(offset.x ?? 0)} ${px(offset.y ?? 0)} ${px(layer.radius ?? 0)} ${colour}`;
}

function shadowOf({ value, row }: Entry): string | null {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(row.shadows)) {
    const layers = row.shadows.filter(isObject).flatMap((layer) => layerOf(layer) ?? []);

    return layers.length ? layers.join(', ') : null;
  }
  const colour = colourOf(row.color);
  if (colour === null) {
    return null;
  }
  const parts = [px(row.x ?? 0), px(row.y ?? 0), px(row.blur ?? 0), ...(row.spread === undefined ? [] : [px(row.spread)])];

  return `${parts.join(' ')} ${colour}`;
}

type Reader = (entry: Entry) => { kind: TokenKind; name?: string; value: string | null }[];

const single = (kind: TokenKind, valueOf: (entry: Entry) => string | null): Reader => (entry) => [{ kind, value: valueOf(entry) }];

const READERS: Record<string, Reader> = {
  colors: single(TokenKind.Color, (e) => withOpacity(colourOf(e.value), e.row.opacity)),
  border_radius: single(TokenKind.Radius, (e) => radiusOf(e.value)),
  spacing: single(TokenKind.Spacing, (e) => px(e.value)),
  shadows: single(TokenKind.Shadow, shadowOf),
  typography: ({ row }) => [
    { kind: TokenKind.Font, value: typeof row.font_family === 'string' ? row.font_family : null },
    { kind: TokenKind.Size, value: px(row.font_size) }
  ]
};

export function tokensOfStyles(data: unknown): FigmaToken[] {
  const root = parsed(data);
  if (!root) {
    return [];
  }

  return Object.entries(READERS).flatMap(([section, read]) =>
    entriesOf(root[section]).flatMap((entry) => read(entry).flatMap(({ kind, value }) => (value === null ? [] : [{ name: projectNameOf(kind, entry.name), kind, value }])))
  );
}

type Variable = { id: string; name: string; resolvedType: string; variableCollectionId: string; valuesByMode: Record<string, unknown> };
type Collection = { defaultModeId: string; modes: { modeId: string; name: string }[] };

const KIND_OF_FLOAT: [RegExp, TokenKind][] = [
  [/radius|radii|corner/i, TokenKind.Radius],
  [/spac|gap|margin|padding/i, TokenKind.Spacing],
  [/size|text|font/i, TokenKind.Size]
];

function kindOf(variable: Variable): TokenKind | null {
  if (variable.resolvedType === 'COLOR') {
    return TokenKind.Color;
  }

  return variable.resolvedType === 'FLOAT' ? (KIND_OF_FLOAT.find(([pattern]) => pattern.test(variable.name))?.[1] ?? null) : null;
}

const isAlias = (value: unknown): value is { id: string } => isObject(value) && value.type === 'VARIABLE_ALIAS' && typeof value.id === 'string';

const MAX_ALIAS_DEPTH = 8;

function resolved(variables: Record<string, Variable>, variable: Variable, modeName: string, collections: Record<string, Collection>, depth = 0): unknown {
  const collection = collections[variable.variableCollectionId];
  const mode = collection?.modes.find((m) => m.name === modeName);
  const raw = variable.valuesByMode[mode?.modeId ?? collection?.defaultModeId ?? ''];
  if (!isAlias(raw)) {
    return raw;
  }
  const target = variables[raw.id];

  return target && depth < MAX_ALIAS_DEPTH ? resolved(variables, target, modeName, collections, depth + 1) : undefined;
}

const textOf = (kind: TokenKind, value: unknown): string | null => (kind === TokenKind.Color ? colourOf(value) : px(value));

export function tokensOfVariables(data: unknown): FigmaToken[] {
  const meta = parsed(data)?.meta;
  if (!isObject(meta) || !isObject(meta.variables)) {
    return [];
  }
  const variables = meta.variables as Record<string, Variable>;
  const collections = (isObject(meta.variableCollections) ? meta.variableCollections : {}) as Record<string, Collection>;

  return Object.values(variables).flatMap((variable) => {
    const kind = kindOf(variable);
    const collection = collections[variable.variableCollectionId];
    if (kind === null || !collection) {
      return [];
    }
    const name = projectNameOf(kind, variable.name);
    const defaultName = collection.modes.find((m) => m.modeId === collection.defaultModeId)?.name ?? '';
    const base = textOf(kind, resolved(variables, variable, defaultName, collections));
    if (base === null) {
      return [];
    }
    const others = collection.modes
      .filter((m) => m.modeId !== collection.defaultModeId)
      .flatMap((m) => {
        const value = textOf(kind, resolved(variables, variable, m.name, collections));

        return value === null || value === base ? [] : [{ name, kind, value, mode: m.name }];
      });

    return [{ name, kind, value: base }, ...others];
  });
}
