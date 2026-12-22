import { inProject } from '../transport/hub';
import type { Thread } from '../transport/types';

const matches = (thread: Thread, words: string): boolean => `${thread.title}\n${thread.last}`.toLowerCase().includes(words);

const isHidden = (thread: Thread, all: Thread[]): boolean => thread.parent != null && all.some((other) => other.id === thread.parent);

export function listed(all: Thread[], project: string | null, query: string): Thread[] {
  const words = query.trim().toLowerCase();
  const here = inProject(all, project);

  return words === '' ? here.filter((thread) => !isHidden(thread, all)) : here.filter((thread) => matches(thread, words));
}
