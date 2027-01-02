import { ToolStatus } from '../ai/agent-session';
import { DESIGN_GUIDE } from '../design-data/guide';
import { ItemKind, type Item } from '../ai/transcript';

type Source = { kind?: string; title?: RegExp; read: string };

const DESIGN_READ = 'a design file';

const SOURCES: Source[] = [
  { kind: 'fetch', read: 'the web' },
  { title: /\bmcp__(?!feega__)/, read: 'an app through MCP' },
  { title: /feega_(run_app_tool|app_tools)/, read: 'a connected app' },
  { title: /feega_penpot/, read: 'a Penpot file' },
  { title: /feega_designs/, read: DESIGN_READ },
  { kind: 'execute', title: /\b(curl|wget|http)|\bgh (issue|pr|api|run)\b/, read: 'the network from a shell' }
];

export const UNATTENDED = 'it runs on its own, outside a chat';

const matches = (source: Source, kind: string, title: string): boolean => (source.kind === undefined || source.kind === kind) && (source.title === undefined || source.title.test(title));

const sourceOf = (item: Item): string | null => {
  if (item.kind === ItemKind.User && item.context?.includes(DESIGN_GUIDE)) {
    return DESIGN_READ;
  }
  if (item.kind !== ItemKind.Tool || item.tool.status === ToolStatus.Failed) {
    return null;
  }

  return SOURCES.find((source) => matches(source, item.tool.kind, item.tool.title))?.read ?? null;
};

export function taintOf(items: Item[], peerTainted: (slug: string) => boolean): string | null {
  for (const item of items) {
    const read = sourceOf(item);
    if (read) {
      return `it read ${read}`;
    }
    if (item.kind === ItemKind.Peer && item.from.address) {
      return `it heard from ${item.from.name}, another chat`;
    }
    if (item.kind === ItemKind.Peer && peerTainted(item.from.slug)) {
      return `${item.from.name} read untrusted content`;
    }
  }

  return null;
}
