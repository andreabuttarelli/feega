import type { DirectTurn } from '../../../../packages/direct-answer/src';

const MIN_TURNS = 1;
const MAX_TURNS = 40;
const MAX_CHARS = 60_000;

export function validTurns(value: unknown): DirectTurn[] | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const raw = (value as { turns?: unknown }).turns;
  if (!Array.isArray(raw) || raw.length < MIN_TURNS || raw.length > MAX_TURNS) {
    return null;
  }

  const turns: DirectTurn[] = [];
  let chars = 0;

  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return null;
    }

    const { role, content } = item as { role?: unknown; content?: unknown };
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') {
      return null;
    }

    chars += content.length;
    if (chars > MAX_CHARS) {
      return null;
    }

    turns.push({ role, content });
  }

  if (turns[0].role !== 'user' || turns[turns.length - 1].role !== 'user') {
    return null;
  }

  return turns;
}
