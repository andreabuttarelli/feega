import { LIGHT } from './css-tokens';
import { Kind, type ImportToken } from './import-kinds';
import { colourOf } from './token-colour';
import { lengthOf } from './token-math';
import { kindOfName, projectNameOf } from './token-names';

export type PenpotTokens = { tokens: ImportToken[]; leftOut: number };

type Json = Record<string, unknown>;
type Token = { type: string; value: unknown };
type Tokens = Map<string, Token>;
type Theme = { name: string; group: string; sets: string[] };
type Written = { kind: Kind; value: string };
type Source = { path: string; tokens: ImportToken[] };
type Read = { tokens: Map<string, ImportToken>; leftOut: string[] };

const DISABLED = 'disabled';

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const objectOf = (value: unknown): Json => (isObject(value) ? value : {});
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const textOf = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');

const REFERENCE = /\{([^{}]+)\}/g;
const ONE_REFERENCE = /^\{([^{}]+)\}$/;

function resolved(tokens: Tokens, value: unknown, trail: string[] = []): unknown {
  const target = (name: string): unknown => {
    const found = tokens.get(name.trim());

    return found && !trail.includes(name.trim()) ? resolved(tokens, found.value, [...trail, name.trim()]) : undefined;
  };

  if (Array.isArray(value)) {
    return value.map((item) => resolved(tokens, item, trail));
  }
  if (isObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, resolved(tokens, item, trail)]));
  }
  if (typeof value !== 'string') {
    return value;
  }

  const whole = ONE_REFERENCE.exec(value.trim());
  if (whole) {
    return target(whole[1]);
  }

  return value.replace(REFERENCE, (reference, name: string) => {
    const text = textOf(target(name));

    return text ? (lengthOf(text) === null ? text : `(${text})`) : reference;
  });
}

const HEX_WITH_ALPHA = /^rgba?\(\s*(#[0-9a-f]{3,8})\s*,\s*([\d.]+%?)\s*\)$/i;
const NAMED_COLOUR = /^[a-z]+$/i;
const HEX_PAIRS = /^#(..)(..)(..)/;
const HEX_BASE = 16;

function withAlpha(hex: string, alpha: string): string | null {
  const channels = HEX_PAIRS.exec(colourOf(hex) ?? '')?.slice(1).map((pair) => parseInt(pair, HEX_BASE));

  return channels ? `rgba(${channels.join(', ')}, ${alpha})` : null;
}

function colour(value: unknown): string | null {
  const text = textOf(value).toLowerCase();
  const mixed = HEX_WITH_ALPHA.exec(text);
  if (mixed) {
    return withAlpha(mixed[1], mixed[2]);
  }

  return colourOf(text) || NAMED_COLOUR.test(text) ? text : null;
}

const length = (value: unknown): string | null => lengthOf(textOf(value));

const FONT_NAME = /^[\p{L}\p{N}\p{M} _.+-]+$/u;

function font(value: unknown): string | null {
  const names = (Array.isArray(value) ? value.flat() : [value]).flatMap((each) => textOf(each).split(',')).map((name) => name.trim());

  return names.length && names.every((name) => FONT_NAME.test(name)) ? names.join(', ') : null;
}

function layer(value: unknown): string | null {
  const shadow = objectOf(value);
  const parts = [length(shadow.offsetX ?? 0), length(shadow.offsetY ?? 0), length(shadow.blur ?? 0), length(shadow.spread ?? 0), colour(shadow.color)];
  if (parts.includes(null)) {
    return null;
  }

  return `${String(shadow.inset) === 'true' ? 'inset ' : ''}${parts.join(' ')}`;
}

function shadow(value: unknown): string | null {
  const layers = (Array.isArray(value) ? value : [value]).map(layer);

  return layers.length && !layers.includes(null) ? layers.join(', ') : null;
}

const written = (kind: Kind | null, value: string | null): Written[] => (kind && value ? [{ kind, value }] : []);

const typography = (family: unknown, size: unknown): Written[] => [...written(Kind.Font, font(family)), ...written(Kind.Size, length(size))];

const READERS: Record<string, (value: unknown, name: string) => Written[]> = {
  color: (value) => written(Kind.Color, colour(value)),
  borderRadius: (value) => written(Kind.Radius, length(value)),
  spacing: (value) => written(Kind.Spacing, length(value)),
  dimension: (value, name) => written(kindOfName(name), length(value)),
  fontFamilies: (value) => written(Kind.Font, font(value)),
  fontSizes: (value) => written(Kind.Size, length(value)),
  shadow: (value) => written(Kind.Shadow, shadow(value)),
  typography: (value) => typography(objectOf(value).fontFamilies, objectOf(value).fontSizes)
};

function named(path: string, values: Written[]): Source {
  const tokens = values.map(({ kind, value }) => ({ name: projectNameOf(kind, path), kind, value })).filter(({ name }) => !name.endsWith('-'));

  return { path, tokens };
}

function collected(sources: Source[]): Read {
  const tokens = new Map(sources.flatMap((source) => source.tokens).map((token) => [token.name, token]));

  return { tokens, leftOut: sources.filter((source) => !source.tokens.length).map((source) => source.path) };
}

const readTokens = (tokens: Tokens): Read =>
  collected([...tokens].map(([name, { type, value }]) => named(name.replaceAll('.', '/'), READERS[type]?.(resolved(tokens, value, [name]), name) ?? [])));

const OPAQUE = 1;

function libraryColour(asset: Json): Written[] {
  const hex = colour(asset.color);
  const opacity = typeof asset.opacity === 'number' ? asset.opacity : OPAQUE;

  return written(Kind.Color, hex && opacity < OPAQUE ? withAlpha(hex, String(opacity)) : hex);
}

function readLibrary(data: Json): Read {
  const assets = (section: unknown, read: (asset: Json) => Written[]) =>
    Object.values(objectOf(section))
      .filter(isObject)
      .map((asset) => named(`${textOf(asset.path)}/${textOf(asset.name)}`, read(asset)));

  return collected([...assets(data.colors, libraryColour), ...assets(data.typographies, (asset) => typography(asset.fontFamily, asset.fontSize))]);
}

function tokensIn(node: Json, path: string[] = []): [string, Token][] {
  if ('$value' in node) {
    return [[path.join('.'), { type: textOf(node.$type), value: node.$value }]];
  }

  return Object.entries(node).flatMap(([key, child]) => (isObject(child) ? tokensIn(child, [...path, key]) : []));
}

function themesOf(library: Json): Theme[] {
  return listOf(library.$themes)
    .filter(isObject)
    .map((theme) => ({
      name: textOf(theme.name),
      group: textOf(theme.group),
      sets: Object.entries(objectOf(theme.selectedTokenSets)).flatMap(([set, state]) => (state === DISABLED ? [] : [set]))
    }));
}

const isLight = (theme: Theme) => theme.name.toLowerCase() === LIGHT.toLowerCase();

function baseThemes(themes: Theme[], active: unknown[]): Theme[] {
  const groups = [...new Set(themes.map((theme) => theme.group))];
  const isActive = (theme: Theme) => active.includes(`${theme.group}/${theme.name}`);

  return groups.map((group) => {
    const members = themes.filter((theme) => theme.group === group);

    return members.find(isLight) ?? members.find(isActive) ?? members[0];
  });
}

function setsOf(library: Json): { base: Tokens; modes: { name: string; tokens: Tokens }[] } {
  const metadata = objectOf(library.$metadata);
  const names = Object.keys(library).filter((name) => !name.startsWith('$'));
  const order = [...new Set([...listOf(metadata.tokenSetOrder).map(textOf), ...names])].filter((name) => names.includes(name));
  const merged = (sets: string[]): Tokens => new Map(order.filter((name) => sets.includes(name)).flatMap((name) => tokensIn(objectOf(library[name]))));

  const themes = themesOf(library);
  const activeSets = listOf(metadata.activeSets).map(textOf);
  if (!themes.length) {
    return { base: merged(activeSets.length ? activeSets : names), modes: [] };
  }

  const chosen = baseThemes(themes, listOf(metadata.activeThemes));
  const others = themes.filter((theme) => !chosen.includes(theme));
  const swapped = (theme: Theme) => [...chosen.filter((base) => base.group !== theme.group), theme];

  return {
    base: merged(chosen.flatMap((theme) => theme.sets)),
    modes: others.map((theme) => ({ name: theme.name, tokens: merged(swapped(theme).flatMap(({ sets }) => sets)) }))
  };
}

export function tokensOfPenpot(file: unknown): PenpotTokens {
  const data = objectOf(objectOf(file).data);
  const { base, modes } = setsOf(objectOf(data.tokensLib));
  const library = readLibrary(data);
  const read = readTokens(base);
  const tokens = new Map([...library.tokens, ...read.tokens]);

  const variants = modes.map(({ name, tokens: themed }) => ({ name, read: readTokens(themed) }));
  const differing = variants.flatMap(({ name, read: themed }) =>
    [...themed.tokens.values()].filter((token) => tokens.get(token.name)?.value !== token.value).map((token) => ({ ...token, mode: name }))
  );

  const unread = new Set([...read.leftOut, ...variants.flatMap((variant) => variant.read.leftOut)]);

  return { tokens: [...tokens.values(), ...differing], leftOut: library.leftOut.length + unread.size };
}
