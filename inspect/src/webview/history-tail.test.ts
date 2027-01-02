import { describe, expect, it } from 'vitest';
import { ItemKind, type Item } from '../host/ai/transcript';
import { earlierFrom, isShown, tailFrom } from './history-tail';

const LONG = 'x'.repeat(1_000);
const replies = (count: number): Item[] => Array.from({ length: count }, () => ({ kind: ItemKind.Agent, text: LONG }));
const tools = (count: number): Item[] => Array.from({ length: count }, () => ({ kind: ItemKind.Tool, tool: { title: 'Read', status: 'done', diffs: [] } }) as unknown as Item);
const quiet = isShown({ thoughts: false, plans: false, tools: false });

describe('the part of a chat that is drawn', () => {
  it('shows a short chat whole', () => {
    expect(tailFrom(replies(5), 0, quiet)).toBe(0);
  });

  it('draws only the end of a long chat', () => {
    expect(tailFrom(replies(500), 0, quiet)).toBeGreaterThan(480);
  });

  it('does not count hidden tool rows, so a long run of them never leaves the chat empty', () => {
    expect(tailFrom([...replies(20), ...tools(1_000)], 0, quiet)).toBeLessThan(20);
  });

  it('stays still while a reply grows, and moves only when twice the room is used', () => {
    const start = tailFrom(replies(500), 0, quiet);

    expect(tailFrom(replies(505), start, quiet)).toBe(start);
    expect(tailFrom(replies(540), start, quiet)).toBeGreaterThan(start);
  });

  it('starts over for a shorter chat', () => {
    expect(tailFrom(replies(3), 480, quiet)).toBe(0);
  });

  it('reaches the first message after enough steps back', () => {
    const items = replies(100);
    let from = tailFrom(items, 0, quiet);
    const seen = [from];
    while (from > 0) {
      from = earlierFrom(items, from, quiet);
      seen.push(from);
    }

    expect(seen.length).toBeGreaterThan(3);
    expect([...seen].sort((a, b) => b - a)).toEqual(seen);
  });
});
