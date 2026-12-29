import { DESIGN_GUIDE } from '../design-data/guide';
import { leanActionsOf, leanEntryOf, word, type ToolFacts } from './action-class';

export enum TaintSource {
  Web = 'a web page',
  Email = 'an email',
  GitHub = 'a GitHub issue or comment',
  Webhook = 'a webhook payload',
  Scrape = 'a scraped page',
  Design = 'a design file'
}

type Row = { source: TaintSource; test: (tool: ToolFacts) => boolean };

const DESIGN_FAMILIES = new Set(['feega_penpot', 'feega_designs']);

const titled = (pattern: RegExp) => (tool: ToolFacts) => tool.kind === 'other' && pattern.test(tool.title);

const commanded = (pattern: RegExp) => (tool: ToolFacts) => tool.command !== undefined && pattern.test(tool.command);

const leanDesign = (tool: ToolFacts) => leanActionsOf(tool).some((action) => DESIGN_FAMILIES.has(leanEntryOf(action)?.family ?? ''));

const ROWS: Row[] = [
  { source: TaintSource.GitHub, test: titled(/github.*(issue|comment|discussion|pull|review)/i) },
  { source: TaintSource.GitHub, test: commanded(/\bgh\s+(issue|pr|api|discussion)\b/) },
  { source: TaintSource.Email, test: titled(word('gmail|email|mail|inbox|imap')) },
  { source: TaintSource.Webhook, test: titled(word('webhook')) },
  { source: TaintSource.Scrape, test: titled(word('scrape|scraper|crawl|firecrawl|apify')) },
  { source: TaintSource.Design, test: titled(word('feega_penpot|feega_designs')) },
  { source: TaintSource.Design, test: leanDesign },
  { source: TaintSource.Web, test: (tool) => tool.kind === 'fetch' },
  { source: TaintSource.Web, test: titled(word('webfetch|websearch|web[_ ]fetch|web[_ ]search|browse|browser')) },
  { source: TaintSource.Web, test: commanded(/\b(curl|wget)\b/) }
];

export const taintOf = (tool: ToolFacts): TaintSource | null => ROWS.find((row) => row.test(tool))?.source ?? null;

export const taintOfPrompt = (prompt: string): TaintSource | null => (prompt.includes(DESIGN_GUIDE) ? TaintSource.Design : null);

export const tainting = (taint: TaintSource[], source: TaintSource): TaintSource[] => (taint.includes(source) ? taint : [...taint, source]);
