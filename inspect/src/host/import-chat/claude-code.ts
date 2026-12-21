import { EntryKind, Role, firstAsk, jsonLines, merged, type Entry, type Parsed } from './turns';

type Block = { type?: string; text?: string; name?: string; input?: Record<string, unknown> };

type Row = { type?: string; isMeta?: boolean; isSidechain?: boolean; sessionId?: string; cwd?: string; timestamp?: string; summary?: string; message?: { content?: string | Block[] } };

const NOISE = ['<command-name>', '<local-command', '<system-reminder>', 'Caveat:', '[Request interrupted'];

const FILE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit']);

const textOf = (content: string | Block[] | undefined): string => {
  if (typeof content === 'string') {
    return content;
  }

  return (content ?? []).flatMap((block) => (block.type === 'text' && block.text ? [block.text] : [])).join('\n\n');
};

const isNoise = (text: string): boolean => NOISE.some((start) => text.trimStart().startsWith(start));

const asString = (value: unknown): string | null => (typeof value === 'string' ? value : null);

function editsOf(content: string | Block[] | undefined): Entry[] {
  if (typeof content === 'string') {
    return [];
  }

  return (content ?? []).flatMap((block): Entry[] => {
    const path = asString(block.input?.file_path);
    if (block.type !== 'tool_use' || !block.name || !FILE_TOOLS.has(block.name) || path === null) {
      return [];
    }

    return [{ kind: EntryKind.Edit, path, before: asString(block.input?.old_string), after: asString(block.input?.new_string) ?? asString(block.input?.content) ?? '' }];
  });
}

function entriesOf(row: Row): Entry[] {
  if (row.isMeta || row.isSidechain) {
    return [];
  }
  const text = textOf(row.message?.content).trim();
  if (row.type === 'user') {
    return text && !isNoise(text) ? [{ kind: EntryKind.Say, role: Role.User, text }] : [];
  }
  if (row.type !== 'assistant') {
    return [];
  }

  return [...(text ? [{ kind: EntryKind.Say as const, role: Role.Assistant, text }] : []), ...editsOf(row.message?.content)];
}

export function parseClaudeCode(text: string): Parsed {
  const rows = jsonLines(text) as Row[];
  const entries = merged(rows.flatMap(entriesOf));
  const stamps = rows.flatMap((row) => (row.timestamp ? [Date.parse(row.timestamp)] : [])).filter((at) => !Number.isNaN(at));
  const summary = rows.findLast((row) => row.type === 'summary' && row.summary)?.summary;

  return {
    id: rows.find((row) => row.sessionId)?.sessionId ?? '',
    cwd: rows.find((row) => row.cwd)?.cwd ?? null,
    title: summary ?? firstAsk(entries),
    at: Math.max(0, ...stamps),
    entries
  };
}
