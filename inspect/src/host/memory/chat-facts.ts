import type { Item } from '../ai/transcript';
import type { ChatFacts } from './memory-host';
import { taintOf } from './taint';

export type Transcripts = {
  of: (id: string) => { slug: string | null; items: Item[] } | null;
  ofSlug: (slug: string) => Item[][];
};

const readsUntrusted = (transcripts: Transcripts, items: Item[], visited: ReadonlySet<string>): string | null =>
  taintOf(items, (slug) => !visited.has(slug) && transcripts.ofSlug(slug).some((theirs) => readsUntrusted(transcripts, theirs, new Set([...visited, slug])) !== null));

export function chatFacts(transcripts: Transcripts, id: string): ChatFacts | null {
  const chat = transcripts.of(id);
  if (!chat) {
    return null;
  }

  return { slug: chat.slug, taint: readsUntrusted(transcripts, chat.items, new Set(chat.slug ? [chat.slug] : [])) };
}
