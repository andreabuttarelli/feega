import { EntryKind, Role, firstAsk, merged, titleOf, type Entry, type Parsed } from './turns';

type Loose = Record<string, any>;

const CHUNK_MAX = 1000;

const LABELS: Record<string, Role> = { you: Role.User, user: Role.User, human: Role.User, me: Role.User, claude: Role.Assistant, assistant: Role.Assistant, chatgpt: Role.Assistant, gpt: Role.Assistant, ai: Role.Assistant };

const LABEL_LINE = /^\s*(?:#{1,6}\s*|\*\*)?(you|user|human|me|claude|assistant|chatgpt|gpt|ai)(?:\*\*)?\s*(?::|\n|$)\s*(.*)$/i;

const say = (role: Role, text: string): Entry[] => (text.trim() ? [{ kind: EntryKind.Say, role, text: text.trim() }] : []);

const partsText = (value: unknown): string => {
  if (typeof value === 'string') {
    return value;
  }
  if (!Array.isArray(value)) {
    return '';
  }

  return value.map((part) => (typeof part === 'string' ? part : typeof part?.text === 'string' ? part.text : '')).filter(Boolean).join('\n\n');
};

const roleOf = (name: unknown): Role | null => (typeof name === 'string' ? (LABELS[name.toLowerCase()] ?? null) : null);

function fromLabelled(text: string): Entry[] | null {
  const entries: Entry[] = [];
  let role: Role | null = null;
  let buffer: string[] = [];
  const flush = () => role && entries.push(...say(role, buffer.join('\n')));

  for (const line of text.split('\n')) {
    const label = LABEL_LINE.exec(line);
    if (label) {
      flush();
      role = LABELS[label[1].toLowerCase()];
      buffer = [label[2]];
      continue;
    }
    buffer.push(line);
  }
  flush();

  return entries.length ? entries : null;
}

function chunked(text: string): Entry[] {
  const entries: Entry[] = [];
  let open = '';
  for (const paragraph of text.split(/\n\s*\n/)) {
    if (open && open.length + paragraph.length > CHUNK_MAX) {
      entries.push(...say(Role.User, open));
      open = '';
    }
    open = open ? `${open}\n\n${paragraph}` : paragraph;
  }
  entries.push(...say(Role.User, open));

  return entries;
}

const fromMessages = (list: Loose[]): Entry[] => list.flatMap((one) => say(roleOf(one.role ?? one.sender ?? one.author?.role) ?? Role.User, partsText(one.content ?? one.text ?? one.parts)));

const stampOf = (one: Loose): number => Number(Date.parse(String(one.updated_at ?? ''))) || Number(one.update_time ?? 0) || 0;

function fromChatGpt(conversation: Loose): Entry[] {
  const nodes = Object.values(conversation.mapping as Record<string, Loose>)
    .flatMap((node) => (node?.message ? [node.message as Loose] : []))
    .filter((message) => roleOf(message.author?.role) !== null)
    .sort((a, b) => (a.create_time ?? 0) - (b.create_time ?? 0));

  return nodes.flatMap((message) => say(roleOf(message.author.role)!, partsText(message.content?.parts)));
}

function conversationOf(value: unknown): { title: string; entries: Entry[] } | null {
  const list = Array.isArray(value) ? (value as Loose[]) : [value as Loose];
  const newest = [...list].sort((a, b) => stampOf(a) - stampOf(b)).at(-1);
  if (!newest || typeof newest !== 'object') {
    return null;
  }
  if (newest.mapping && typeof newest.mapping === 'object') {
    return { title: String(newest.title ?? ''), entries: fromChatGpt(newest) };
  }
  if (Array.isArray(newest.chat_messages)) {
    return { title: String(newest.name ?? ''), entries: fromMessages(newest.chat_messages) };
  }
  if (Array.isArray(newest.messages)) {
    return { title: String(newest.title ?? ''), entries: fromMessages(newest.messages) };
  }

  return typeof newest.role === 'string' || typeof newest.sender === 'string' ? { title: '', entries: fromMessages(list) } : null;
}

function jsonConversation(text: string): { title: string; entries: Entry[] } | null {
  if (!/^\s*[[{]/.test(text)) {
    return null;
  }
  try {
    return conversationOf(JSON.parse(text));
  } catch {
    return null;
  }
}

export function parsePasted(text: string): Parsed {
  const json = jsonConversation(text);
  const entries = merged(json?.entries ?? fromLabelled(text) ?? chunked(text));

  return { id: '', cwd: null, title: json?.title ? titleOf(json.title) : firstAsk(entries), at: 0, entries };
}
