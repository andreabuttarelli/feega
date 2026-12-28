import type { Brief } from '../../../../packages/swipe-model/src';

export type DecisionBrief = Brief;

const MAX_CHARS: Record<keyof DecisionBrief, number> = { asks: 140, onYes: 200, consequences: 400, details: 20_000 };

const JSON_BLOCK = /```json\s*([\s\S]*)```/;

const textOf = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export function briefFrom(raw: unknown): DecisionBrief | undefined {
  const given = (raw ?? {}) as Partial<Record<keyof DecisionBrief, unknown>>;
  const asks = textOf(given.asks, MAX_CHARS.asks);
  const onYes = textOf(given.onYes, MAX_CHARS.onYes);
  const consequences = textOf(given.consequences, MAX_CHARS.consequences);
  if (!asks || !onYes || !consequences) {
    return undefined;
  }

  return { asks, onYes, consequences, details: textOf(given.details, MAX_CHARS.details) };
}

export function splitReply(reply: string): { said: string; brief: DecisionBrief | undefined } {
  const found = JSON_BLOCK.exec(reply);
  if (!found) {
    return { said: reply, brief: undefined };
  }

  try {
    return { said: reply.replace(found[0], ''), brief: briefFrom(JSON.parse(found[1])) };
  } catch {
    return { said: reply.replace(found[0], ''), brief: undefined };
  }
}
