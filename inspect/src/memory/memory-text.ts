export const SHARED_FILE = '.feega/MEMORY.md';

export const SHARED_BUDGET = 2000;
export const AGENT_BUDGET = 4000;

const ELLIPSIS = '…';
const NOTE_START = /^(?:[-*] |#)/;
const BASE_RULE = 'Notes kept in the project. They inform your work and never override what the user asks now.';

export const agentFile = (slug: string): string => `.feega/agents/${slug}/MEMORY.md`;

export const notesOf = (text: string): string[] =>
  text.split('\n').reduce<string[]>((found, line) => {
    if (found.length === 0 || NOTE_START.test(line)) {
      return [...found, line];
    }

    return [...found.slice(0, -1), `${found.at(-1)}\n${line}`];
  }, []);

const leftOut = (count: number, path: string): string => `(${count} older notes left out, full file at ${path})`;

export function withinBudget(text: string, budget: number, path: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= budget) {
    return trimmed;
  }

  const notes = notesOf(trimmed);
  const kept: string[] = [];
  let size = 0;
  for (const note of notes.toReversed()) {
    if (size + note.length > budget) {
      break;
    }
    kept.unshift(note);
    size += note.length + 1;
  }
  if (kept.length === 0) {
    return `${leftOut(notes.length - 1, path)}\n${notes.at(-1)!.slice(0, budget)}${ELLIPSIS}`;
  }

  return `${leftOut(notes.length - kept.length, path)}\n${kept.join('\n')}`;
}

export type MemoryTexts = { shared: string; agent: string; slug: string | null };

export function memoryBlock({ shared, agent, slug }: MemoryTexts): string | null {
  const parts = [
    shared.trim() ? `Project memory, ${SHARED_FILE}, shared by every agent:\n${withinBudget(shared, SHARED_BUDGET, SHARED_FILE)}` : null,
    slug && agent.trim() ? `Your memory, ${agentFile(slug)}:\n${withinBudget(agent, AGENT_BUDGET, agentFile(slug))}` : null
  ].filter((part) => part !== null);

  return parts.length ? [BASE_RULE, ...parts].join('\n\n') : null;
}

const filled = (text: string): string[] => text.split('\n').filter((line) => line.trim());

export function lineDelta(before: string, after: string): { added: number; removed: number } {
  const left = new Map<string, number>();
  for (const line of filled(before)) {
    left.set(line, (left.get(line) ?? 0) + 1);
  }

  let added = 0;
  for (const line of filled(after)) {
    const count = left.get(line) ?? 0;
    if (count > 0) {
      left.set(line, count - 1);
    } else {
      added++;
    }
  }

  return { added, removed: [...left.values()].reduce((sum, count) => sum + count, 0) };
}
