import { diffSummary } from './diff-summary';
import { ItemKind, type Item } from './transcript';

export const HANDOFF_BUDGET = 12000;

const TEXT_LIMIT = 1200;
const TEXT_HEAD = 700;
const TEXT_TAIL = 400;
const ERROR_LINES = 6;
const ERROR_LINE_MAX = 300;
const DIGEST_SHARE = 3000;
const DIGEST_ENTRIES = 8;
const DIGEST_ENTRY_MAX = 160;
const ELLIPSIS = '…';
const OPENED = '<earlier_conversation>';
const CLOSED = '</earlier_conversation>\nThe earlier conversation ends here and is already answered. Answer the new message below.';

type Line = { at: number; text: string };

const squeezed = (text: string): string => text.replace(/\s+/g, ' ').trim();

const gist = (text: string): string => {
  const flat = squeezed(text);

  return flat.length > DIGEST_ENTRY_MAX ? `${flat.slice(0, DIGEST_ENTRY_MAX)}${ELLIPSIS}` : flat;
};

const clipped = (text: string): string => {
  if (text.length <= TEXT_LIMIT) {
    return text;
  }

  return `${text.slice(0, TEXT_HEAD)} […${text.length - TEXT_HEAD - TEXT_TAIL} characters left out] ${text.slice(-TEXT_TAIL)}`;
};

const errorText = (text: string): string => {
  const lines = text.split('\n');
  const shown = lines.slice(0, ERROR_LINES).map((line) => (line.length > ERROR_LINE_MAX ? `${line.slice(0, ERROR_LINE_MAX)}${ELLIPSIS}` : line));
  const more = lines.length - shown.length;

  return more > 0 ? [...shown, `(+${more} more lines)`].join('\n') : shown.join('\n');
};

function linesOf(item: Item): string[] {
  switch (item.kind) {
    case ItemKind.User:
      return [`User: ${clipped(item.text)}`];
    case ItemKind.Agent:
      return [`Assistant: ${clipped(item.text)}`];
    case ItemKind.Tool:
      return [`Tool: ${item.tool.title} (${item.tool.kind}, ${item.tool.status})`, ...item.tool.diffs.map((diff) => `  diff ${diffSummary(diff)}`)];
    case ItemKind.Error:
      return [`Error: ${errorText(item.text)}`];
    case ItemKind.Peer:
      return [`Peer ${item.from.name} (${item.peer}): ${clipped(item.text)}`];
    case ItemKind.Permission:
      return item.answer === undefined ? [] : [`Decision: ${item.tool.title} (${item.answer})`];
    case ItemKind.Plan:
      return [`Plan: ${item.entries.map((entry) => `${entry.content} [${entry.status}]`).join('; ')}`];
    case ItemKind.Note:
      return [`Note: ${item.text}`];
    case ItemKind.Thought:
      return [];
  }
}

const rendered = (items: Item[]): Line[] => items.flatMap((item, index) => linesOf(item).map((text) => ({ at: index + 1, text })));

const sizeOf = (line: Line): number => line.text.length + String(line.at).length + 3;

const tagged = ({ at, text }: Line): string => `#${at} ${text}`;

const named = (entries: string[]): string => entries.slice(0, DIGEST_ENTRIES).join(' | ');

function digestOf(items: Item[], upTo: number): string[] {
  const older = items.slice(0, upTo);
  const entries = (pick: (item: Item, at: number) => string | null): string[] => older.flatMap((item, index) => pick(item, index + 1) ?? []);
  const files = [...new Set(older.flatMap((item) => (item.kind === ItemKind.Tool ? item.tool.diffs.map((diff) => diff.path) : [])))];
  const tools = older.filter((item) => item.kind === ItemKind.Tool).length;
  const asks = entries((item, at) => (item.kind === ItemKind.User ? `#${at} ${gist(item.text)}` : null));
  const errors = entries((item, at) => (item.kind === ItemKind.Error ? `#${at} ${gist(item.text.split('\n')[0])}` : null));
  const peers = entries((item, at) => (item.kind === ItemKind.Peer ? `#${at} ${item.from.name}: ${gist(item.text)}` : null));
  const decisions = entries((item, at) => (item.kind === ItemKind.Permission && item.answer !== undefined ? `#${at} ${item.tool.title} (${item.answer})` : item.kind === ItemKind.Plan ? `#${at} plan: ${gist(item.entries.map((entry) => entry.content).join('; '))}` : null));

  return [
    `Earlier, compacted (${upTo} items, #1 to #${upTo}):`,
    asks.length ? `- User asked: ${named(asks)}` : null,
    files.length ? `- Files changed: ${files.slice(0, DIGEST_ENTRIES * 2).join(', ')}${files.length > DIGEST_ENTRIES * 2 ? `, and ${files.length - DIGEST_ENTRIES * 2} more` : ''}` : null,
    tools ? `- Tool calls: ${tools}` : null,
    errors.length ? `- Errors: ${named(errors)}` : null,
    peers.length ? `- Teammates: ${named(peers)}` : null,
    decisions.length ? `- Decisions: ${named(decisions)}` : null
  ].filter((line) => line !== null);
}

function headOf(from: string, transcript: string | null): string {
  const where = transcript ? ` The full raw transcript is ${transcript}, one JSON item per line, and #N below is line N of it. Read a line there for anything cut or left out.` : '';

  return `This chat continues a conversation held with ${from}.${where}\n${OPENED}`;
}

export function handoffPrompt(from: string, items: Item[], transcript: string | null = null): string | null {
  const lines = rendered(items);
  if (!lines.length) {
    return null;
  }

  const head = headOf(from, transcript);
  const space = HANDOFF_BUDGET - head.length - CLOSED.length - 1;
  const room = space - DIGEST_SHARE;
  const everything = lines.reduce((sum, line) => sum + sizeOf(line), 0);
  if (everything <= space) {
    return [head, ...lines.map(tagged), CLOSED].join('\n');
  }

  const kept: Line[] = [];
  let size = 0;
  for (const line of lines.toReversed()) {
    if (size + sizeOf(line) > room) {
      break;
    }
    kept.unshift(line);
    size += sizeOf(line);
  }
  const firstKept = kept[0]?.at ?? lines.at(-1)!.at;
  const digest = digestOf(items, firstKept - 1).join('\n').slice(0, DIGEST_SHARE);

  return [head, digest, 'Recent:', ...kept.map(tagged), CLOSED].join('\n');
}
