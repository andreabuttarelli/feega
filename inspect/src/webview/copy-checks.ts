import { Severity } from './site-issues';

export enum CopyRule {
  EmDash = 'em-dash',
  MixedQuotes = 'mixed-quotes',
  Ellipsis = 'ellipsis',
  Glyph = 'glyph',
  StockWord = 'stock-word',
  Whitespace = 'whitespace'
}

export enum QuoteStyle {
  Straight = 'straight',
  Curly = 'curly'
}

export type CopyItem = { at: string; tag: string; text: string };

export type CopyFinding = { rule: CopyRule; at: string; was: string; fixed: string | null; label: string; message: string; severity: Severity };

type Page = { items: CopyItem[]; quotes: QuoteStyle | null };

type Rule = { label: string; severity: Severity; flags: (item: CopyItem, page: Page) => boolean; message: string; fix: ((text: string, page: Page) => string) | null };

const EM_DASH = /\s?—\s?/g;
const CURLY = /[‘’“”]/;
const STRAIGHT = /['"]/;
const LABEL_TAGS = new Set(['a', 'button', 'label']);
const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const GLYPH = /\s?[→↗✓✨]|\s?\p{Extended_Pictographic}/gu;
const ODD_SPACE = /[  ​]/g;
const NUMBER_SPACE = /\d[  ]\S/;
const LOADING = /^(loading|saving|sending|please wait|working)/i;
const STOCK = /\b(seamless(ly)?|effortless(ly)?|elevate[sd]?|unlock(s|ed|ing)?|empower(s|ed|ing)?|delve[sd]?|robust|leverage[sd]?|supercharge[sd]?|game-changer|cutting-edge|tapestry)\b/gi;

export const MAX_EM_DASHES = 1;
export const MAX_GLYPHS = 2;
export const MAX_STOCK_WORDS = 2;

const count = (items: CopyItem[], pattern: RegExp) => items.reduce((sum, item) => sum + (item.text.match(pattern)?.length ?? 0), 0);

const decorated = (item: CopyItem) => LABEL_TAGS.has(item.tag) || HEADING_TAGS.has(item.tag);

const toStraight = (text: string) => text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');

const apostrophes = (text: string) => text.replace(/(\p{L})'(\p{L})/gu, '$1’$2');

const oddSpaces = (text: string): number => [...text.matchAll(ODD_SPACE)].filter((found) => !NUMBER_SPACE.test(text.slice(Math.max(0, found.index - 1), found.index + 2))).length;

const RULES: Record<CopyRule, Rule> = {
  [CopyRule.EmDash]: {
    label: 'Em dash',
    severity: Severity.Warning,
    message: 'An em dash in the copy. Use a comma or a full stop.',
    flags: (item, page) => item.text.includes('—') && (LABEL_TAGS.has(item.tag) || count(page.items, /—/g) > MAX_EM_DASHES),
    fix: (text) => text.replace(EM_DASH, ', ')
  },
  [CopyRule.MixedQuotes]: {
    label: 'Mixed quotes',
    severity: Severity.Info,
    message: 'Curly and straight quotes are mixed in the project. Match the majority style.',
    flags: (item, page) => (page.quotes === QuoteStyle.Straight ? CURLY.test(item.text) : page.quotes === QuoteStyle.Curly ? STRAIGHT.test(item.text) : false),
    fix: (text, page) => (page.quotes === QuoteStyle.Straight ? toStraight(text) : apostrophes(text))
  },
  [CopyRule.Ellipsis]: {
    label: 'Ellipsis character',
    severity: Severity.Info,
    message: 'The ellipsis character outside a loading state. Use three dots.',
    flags: (item) => item.text.includes('…') && !LOADING.test(item.text.trim()),
    fix: (text) => text.replace(/…/g, '...')
  },
  [CopyRule.Glyph]: {
    label: 'Decorative glyph',
    severity: Severity.Info,
    message: 'An arrow or emoji decorating a heading or button.',
    flags: (item, page) => decorated(item) && new RegExp(GLYPH.source, 'u').test(item.text) && count(page.items.filter(decorated), GLYPH) > MAX_GLYPHS,
    fix: (text) => text.replace(GLYPH, '').trim()
  },
  [CopyRule.StockWord]: {
    label: 'Stock AI word',
    severity: Severity.Warning,
    message: 'Stock AI vocabulary. Say the plain thing.',
    flags: (item, page) => new RegExp(STOCK.source, 'i').test(item.text) && count(page.items, STOCK) > MAX_STOCK_WORDS,
    fix: null
  },
  [CopyRule.Whitespace]: {
    label: 'Odd whitespace',
    severity: Severity.Info,
    message: 'A non-breaking or zero-width space in the copy.',
    flags: (item) => oddSpaces(item.text) > 0,
    fix: (text) => text.replace(/​/g, '').replace(/[  ]/g, ' ')
  }
};

export function quoteStyleOf(items: CopyItem[]): QuoteStyle | null {
  const curly = items.filter((item) => CURLY.test(item.text)).length;
  const straight = items.filter((item) => STRAIGHT.test(item.text)).length;

  return curly > 0 && straight > 0 ? (curly > straight ? QuoteStyle.Curly : QuoteStyle.Straight) : null;
}

export function copyFindings(items: CopyItem[], quotes: QuoteStyle | null = quoteStyleOf(items)): CopyFinding[] {
  const page: Page = { items, quotes };

  return items.flatMap((item) =>
    (Object.keys(RULES) as CopyRule[]).flatMap((rule) => {
      const spec = RULES[rule];
      if (!spec.flags(item, page)) {
        return [];
      }
      const fixed = spec.fix ? spec.fix(item.text, page) : null;

      return [{ rule, at: item.at, was: item.text, fixed: fixed !== null && fixed !== item.text ? fixed : null, label: spec.label, message: spec.message, severity: spec.severity }];
    })
  );
}

export const copyFixPrompt = (found: CopyFinding, route: string): string =>
  [`Fix a copy problem on the page ${route}.`, `${found.label}: ${found.message}`, `Where: ${found.at}`, `Text: ${found.was}`, 'Rewrite the text in plain words and edit it in the source.'].join('\n');
