import { EntryKind, Role, firstAsk, jsonLines, merged, type Entry, type Parsed } from './turns';

type Content = { type?: string; text?: string };

type Payload = { type?: string; role?: string; content?: Content[]; name?: string; input?: string; arguments?: string; id?: string; cwd?: string };

type Row = { type?: string; timestamp?: string; payload?: Payload };

const INJECTED = ['<environment_context>', '<user_instructions>', '<user_action>', '# AGENTS.md instructions', '<INSTRUCTIONS>', '<permissions instructions>'];

const PATCH_FILE = /^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm;

const ROLES: Record<string, Role> = { user: Role.User, assistant: Role.Assistant };

const isInjected = (text: string): boolean => INJECTED.some((start) => text.trimStart().startsWith(start));

function sayOf(payload: Payload): Entry[] {
  const role = payload.role ? ROLES[payload.role] : undefined;
  const text = (payload.content ?? []).flatMap((part) => (part.text ? [part.text] : [])).join('\n\n').trim();

  return role && text && !isInjected(text) ? [{ kind: EntryKind.Say, role, text }] : [];
}

function patchOf(payload: Payload): Entry[] {
  const patch = payload.name === 'apply_patch' ? (payload.input ?? payload.arguments ?? '') : '';

  return [...patch.matchAll(PATCH_FILE)].map((found) => ({ kind: EntryKind.Edit, path: found[1].trim(), before: null, after: '' }));
}

function entriesOf(row: Row): Entry[] {
  const payload = row.payload;
  if (row.type !== 'response_item' || !payload) {
    return [];
  }
  if (payload.type === 'message') {
    return sayOf(payload);
  }

  return payload.type === 'custom_tool_call' || payload.type === 'function_call' ? patchOf(payload) : [];
}

export function cwdOfHead(line: string): string | null {
  const [row] = jsonLines(line) as Row[];

  return row?.type === 'session_meta' && typeof row.payload?.cwd === 'string' ? row.payload.cwd : null;
}

export function parseCodex(text: string): Parsed {
  const rows = jsonLines(text) as Row[];
  const meta = rows.find((row) => row.type === 'session_meta')?.payload;
  const entries = merged(rows.flatMap(entriesOf));
  const stamps = rows.flatMap((row) => (row.timestamp ? [Date.parse(row.timestamp)] : [])).filter((at) => !Number.isNaN(at));

  return { id: meta?.id ?? '', cwd: meta?.cwd ?? null, title: firstAsk(entries), at: Math.max(0, ...stamps), entries };
}
