import { BlockKind, type Block, type Page } from './page';

const SNIPPET_WIDTH = 70;
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B06}\u{2B07}]/u;
const EMOJI_LEAD = /^\s*[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}]/u;
const ARROWS = /[→↗➜➔⟶✨✓✔]/gu;

const around = (text: string, index: number, length: number): string => {
  const start = Math.max(0, index - SNIPPET_WIDTH / 2);
  const end = Math.min(text.length, index + length + SNIPPET_WIDTH / 2);

  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
};

const matches = (blocks: readonly Block[], pattern: RegExp): string[] => {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  const global = new RegExp(pattern.source, flags);

  return blocks.flatMap((block) => [...block.text.matchAll(global)].map((m) => around(block.text, m.index ?? 0, m[0].length)));
};

const inKinds = (page: Page, ...kinds: BlockKind[]) => page.blocks.filter((b) => kinds.includes(b.kind));

const EM_DASH_LIMIT = 2;

export function emDash(page: Page): string[] {
  const all = matches(page.blocks, /—/);
  const loud = matches(inKinds(page, BlockKind.Heading, BlockKind.Button), /—/);

  return loud.length > 0 || all.length >= EM_DASH_LIMIT ? all : [];
}

export function curlyQuotes(page: Page): string[] {
  const curly = matches(page.blocks, /[‘’“”]/);
  const straight = matches(page.blocks, /['"]/);

  return curly.length > 0 && straight.length > 0 ? curly : [];
}

const ARROW_LIMIT = 10;

export function decorArrows(page: Page): string[] {
  const found = matches(page.blocks, ARROWS);

  return found.length >= ARROW_LIMIT ? found : [];
}

const STOCK = /\b(unlock(?:s|ed|ing)?|seamless(?:ly)?|robust|elevate[sd]?|elevating|delve[sd]?|delving|supercharge[sd]?|leverag(?:e|es|ed|ing)|effortless(?:ly)?|empower(?:s|ed|ing)?|cutting-edge|game-?changer|tapestry|streamlin(?:e|es|ed|ing)|unleash(?:es|ed|ing)?|next-level|state-of-the-art|revolutioni[sz](?:e|es|ed|ing)|turbocharge[sd]?|holistic|synerg(?:y|ies)|in the realm of|testament to)\b/gi;
const STOCK_LIMIT = 3;

export function stockWords(page: Page): string[] {
  const found = matches(page.blocks, STOCK);

  return found.length >= STOCK_LIMIT ? found : [];
}

const NOT_X_BUT_Y = [
  /\b(?:it'?s|it’s|this is|that'?s|that’s|isn'?t|isn’t) not (?:just |only |merely )?[^.!?;]{2,50}[.,;—-]\s*(?:it'?s|it’s|it is|this is|but)\b/i,
  /\bnot (?:just|only|merely) [^.!?]{2,60},? but\b/i,
  /(?:^|[.!?]\s+)Not (?:a|an|the|just)? ?[^.!?]{2,40}\.\s+(?:A|An|The|It|Your|Just)\b/
];

export function notXButY(page: Page): string[] {
  return NOT_X_BUT_Y.flatMap((pattern) => matches(page.blocks, pattern));
}

const SMALL_WORDS = new Set(['a', 'an', 'the', 'of', 'to', 'in', 'on', 'for', 'and', 'or', 'with', 'by', 'at', 'is', 'as', 'vs', 'from', 'your', 'our']);
const MIN_TITLE_WORDS = 3;
const TITLE_CASE_SHARE = 0.5;
const TITLE_CASE_MIN = 2;

const isTitleCased = (heading: string): boolean => {
  const words = heading.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w));
  const content = words.filter((w) => !SMALL_WORDS.has(w.toLowerCase()));

  return words.length >= MIN_TITLE_WORDS && content.length >= 2 && content.every((w) => /^[A-Z]/.test(w));
};

export function titleCaseHeadings(page: Page): string[] {
  const headings = inKinds(page, BlockKind.Heading).filter((b) => b.text.split(/\s+/).length >= MIN_TITLE_WORDS);
  const cased = headings.filter((b) => isTitleCased(b.text));

  return cased.length >= TITLE_CASE_MIN && cased.length / headings.length >= TITLE_CASE_SHARE ? cased.map((b) => b.text) : [];
}

export const emojiBullets = (page: Page): string[] => inKinds(page, BlockKind.Item).filter((b) => EMOJI_LEAD.test(b.text)).map((b) => b.text.slice(0, SNIPPET_WIDTH));

export const emojiInCopy = (page: Page): string[] => inKinds(page, BlockKind.Heading, BlockKind.Button).filter((b) => EMOJI.test(b.text)).map((b) => b.text.slice(0, SNIPPET_WIDTH));

const PLACEHOLDER = /lorem ipsum|dolor sit amet|your text here|placeholder text|\b(?:john|jane) doe\b|\bacme(?: inc| corp| co)?\b\.?|\btechcorp\b|your company name/i;

export const placeholderCopy = (page: Page): string[] => matches(page.blocks, PLACEHOLDER);

const GENERIC_CTA = /^(get started|learn more|sign up|try (it )?(for )?free|start (your )?free trial|book a demo|get (a )?demo|read more|click here|join now|contact us|request (a )?demo)\b/i;
const GENERIC_SHARE = 0.8;
const MIN_CTAS = 2;

export function genericCtas(page: Page): string[] {
  const ctas = inKinds(page, BlockKind.Button);
  const generic = ctas.filter((b) => GENERIC_CTA.test(b.text.replace(/[^\w\s]/g, '').trim()));

  return ctas.length >= MIN_CTAS && generic.length / ctas.length >= GENERIC_SHARE ? generic.map((b) => b.text) : [];
}

const THROAT = /\bwelcome to\b|\bwe'?re (?:so )?excited\b|\bwe’re (?:so )?excited\b|\bwe are (?:so )?excited\b|in today'?s (?:fast-paced|digital|modern)|in today’s (?:fast-paced|digital|modern)|in the ever-?(?:evolving|changing)|look no further|are you ready to|whether you'?re an? .{2,30} or an?\b/i;

export const throatClearing = (page: Page): string[] => matches(page.blocks, THROAT);

const COLON_LIMIT = 3;

export function colonHeadlines(page: Page): string[] {
  const found = inKinds(page, BlockKind.Heading).filter((b) => /^[^:]{2,30}:\s+\S/.test(b.text));

  return found.length >= COLON_LIMIT ? found.map((b) => b.text) : [];
}

const AI_LABEL_LIMIT = 2;

export function aiLabel(page: Page): string[] {
  const found = matches(page.blocks, /\bai[- ](?:powered|driven|first|native)\b|\bpowered by (?:ai|gpt|claude|gemini)\b/i);

  return found.length >= AI_LABEL_LIMIT ? found : [];
}

const LOADING = /^(loading|saving|sending|please wait|searching|working|processing|connecting|uploading)/i;

export const ellipsisLabels = (page: Page): string[] =>
  inKinds(page, BlockKind.Heading, BlockKind.Button).filter((b) => b.text.includes('…') && !LOADING.test(b.text)).map((b) => b.text.slice(0, SNIPPET_WIDTH));
