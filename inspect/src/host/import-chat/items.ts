import { basename } from 'node:path';
import { ToolStatus } from '../ai/agent-session';
import { ItemKind, type Item } from '../ai/transcript';
import { EntryKind, Role, type Entry, type Parsed } from './turns';

export enum Shown {
  Open = 'open',
  Collapsed = 'collapsed'
}

const DIFF_MAX = 4000;
const EDIT_KIND = 'edit';

const clipped = (text: string): string => (text.length > DIFF_MAX ? text.slice(0, DIFF_MAX) : text);

function itemOf(entry: Entry, at: number, shown: Shown): Item {
  const imported = shown === Shown.Collapsed ? { imported: true as const } : {};
  if (entry.kind === EntryKind.Edit) {
    return { kind: ItemKind.Tool, tool: { id: `import-${at}`, title: `Edited ${basename(entry.path)}`, kind: EDIT_KIND, status: ToolStatus.Done, diffs: [{ path: entry.path, before: entry.before === null ? null : clipped(entry.before), after: clipped(entry.after) }] }, ...imported };
  }

  return entry.role === Role.User ? { kind: ItemKind.User, text: entry.text, context: null, ...imported } : { kind: ItemKind.Agent, text: entry.text, ...imported };
}

export const itemsOf = (parsed: Parsed, shown: Shown): Item[] => parsed.entries.map((entry, at) => itemOf(entry, at, shown));
