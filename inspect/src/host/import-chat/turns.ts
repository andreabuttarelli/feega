export enum Role {
  User = 'user',
  Assistant = 'assistant'
}

export enum EntryKind {
  Say = 'say',
  Edit = 'edit'
}

export type Say = { kind: EntryKind.Say; role: Role; text: string };

export type Entry = Say | { kind: EntryKind.Edit; path: string; before: string | null; after: string };

export type Parsed = { id: string; cwd: string | null; title: string; at: number; entries: Entry[] };

const TITLE_MAX = 80;
const ELLIPSIS = '…';

export const says = (entries: Entry[]): Say[] => entries.filter((entry): entry is Say => entry.kind === EntryKind.Say);

export const countOf = (parsed: Parsed): number => says(parsed.entries).length;

export const titleOf = (text: string): string => {
  const flat = text.replace(/\s+/g, ' ').trim();

  return flat.length > TITLE_MAX ? `${flat.slice(0, TITLE_MAX)}${ELLIPSIS}` : flat;
};

export const firstAsk = (entries: Entry[]): string => titleOf(says(entries).find((entry) => entry.role === Role.User)?.text ?? '');

export function merged(entries: Entry[]): Entry[] {
  const out: Entry[] = [];
  for (const entry of entries) {
    const last = out.at(-1);
    if (entry.kind === EntryKind.Say && last?.kind === EntryKind.Say && last.role === Role.Assistant && entry.role === Role.Assistant) {
      out[out.length - 1] = { ...last, text: `${last.text}\n\n${entry.text}` };
      continue;
    }
    out.push(entry);
  }

  return out;
}

export function jsonLines(text: string): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) {
      continue;
    }
    try {
      const value = JSON.parse(line);
      if (value && typeof value === 'object') {
        rows.push(value as Record<string, unknown>);
      }
    } catch {
      continue;
    }
  }

  return rows;
}
