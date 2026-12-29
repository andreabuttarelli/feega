import { describe, expect, it } from 'vitest';
import { HANDOFF_BUDGET, handoffPrompt } from './handoff';
import { ItemKind, type Item } from './transcript';

const CLOSED = '</earlier_conversation>\nThe earlier conversation ends here and is already answered. Answer the new message below.';

const said = (text: string): Item => ({ kind: ItemKind.User, text }) as Item;

describe('a replayed history', () => {
  it('says where it starts and where the new message begins', () => {
    const prompt = handoffPrompt('Claude Code', [said('Look at the pricing page')])!;

    expect(prompt).toContain('<earlier_conversation>\n#1 User: Look at the pricing page\n');
    expect(prompt.endsWith(CLOSED)).toBe(true);
  });

  it('keeps both marks, within budget, when it is compacted', () => {
    const prompt = handoffPrompt('Claude Code', Array.from({ length: 60 }, (_, at) => said(`${at} ${'x'.repeat(1000)}`)))!;

    expect(prompt).toContain('<earlier_conversation>\nEarlier, compacted');
    expect(prompt.endsWith(CLOSED)).toBe(true);
    expect(prompt.length).toBeLessThanOrEqual(HANDOFF_BUDGET);
  });
});
