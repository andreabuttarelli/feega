import { Kind, type ImportToken } from '../../../live-edit/src/import-kinds';
import { Brief, CLEAN } from './fixtures';
import { type DesignImporter, type Imported, type Look, type Palette } from './model';

export type FigmaTokens = { tokens: (file: string) => Promise<{ tokens: ImportToken[]; outcome: string; note?: string }> };

const HEX = /^#[0-9a-f]{6}$/i;

const COLOUR_RULES: [RegExp, keyof Palette][] = [
  [/surface|card/i, 'surface'],
  [/background|page|canvas|bg/i, 'page'],
  [/muted|secondary|subtle/i, 'muted'],
  [/border|line|divider|stroke/i, 'line'],
  [/on[-_ ]?(primary|accent)|primary[-_ ]?foreground/i, 'onAccent'],
  [/primary|accent|brand/i, 'accent'],
  [/foreground|ink|text|body/i, 'ink']
];

const DISPLAY_FONT = /display|heading|title|head/i;
const FIRST_FONT = /^\s*['"]?([^,'"]+)/;
const PX = /^(-?\d+(?:\.\d+)?)(px|rem)?$/;
const PX_PER_REM = 16;

const fontName = (value: string) => FIRST_FONT.exec(value)?.[1]?.trim() ?? value;

const radiusPx = (value: string) => {
  const match = PX.exec(value.trim());
  if (!match) {
    return null;
  }

  return Math.round(Number(match[1]) * (match[2] === 'rem' ? PX_PER_REM : 1));
};

const roleOf = (name: string) => COLOUR_RULES.find(([pattern]) => pattern.test(name))?.[1];

const colourOf = (tokens: ImportToken[], key: keyof Palette) => tokens.find((token) => token.kind === Kind.Color && !token.mode && HEX.test(token.value) && roleOf(token.name) === key)?.value;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export function lookFromTokens(tokens: ImportToken[], base: Look): { look: Look; found: string[]; missing: string[] } {
  const keys: (keyof Palette)[] = ['page', 'surface', 'ink', 'muted', 'accent', 'onAccent', 'line'];
  const read = Object.fromEntries(keys.map((key) => [key, colourOf(tokens, key)]).filter(([, value]) => value));
  const fonts = tokens.filter((token) => token.kind === Kind.Font);
  const display = fonts.find((token) => DISPLAY_FONT.test(token.name)) ?? fonts[0];
  const body = fonts.find((token) => !DISPLAY_FONT.test(token.name)) ?? fonts[0];
  const radius = tokens.filter((token) => token.kind === Kind.Radius).map((token) => radiusPx(token.value)).find((value) => value !== null) ?? null;
  const palette = { ...base.palette, ...read, spot: read.accent ?? base.palette.spot };
  const look: Look = { ...base, palette, display: display ? fontName(display.value) : base.display, body: body ? fontName(body.value) : base.body, radius: radius ?? base.radius };
  const missing = [
    ...keys.filter((key) => !read[key]).map((key) => `No ${key === 'onAccent' ? 'text on accent' : key} colour, we use ours`),
    ...(fonts.length ? [] : [`No fonts in the file, ${base.display} stands in`]),
    ...(radius === null ? ['No corner radius, we use ours'] : []),
    ...(tokens.some((token) => token.kind === Kind.Shadow) ? [] : ['No shadows in the file']),
    'Components come later'
  ];
  const found = [plural(Object.keys(read).length, 'colour'), plural(fonts.length, 'font'), ...(radius === null ? [] : [`Corner radius ${radius}`])];

  return { look, found, missing };
}

export const figmaImporter = (api: FigmaTokens, base: Look = CLEAN[Brief.Site]): DesignImporter => ({
  read: async (source, link): Promise<Imported> => {
    const { tokens } = await api.tokens(link);
    const { look, found, missing } = lookFromTokens(tokens, base);

    return { source, fileName: link, look: { ...look, id: 'figma-file', name: 'Your Figma file', mood: 'read from your file' }, found, missing };
  }
});
