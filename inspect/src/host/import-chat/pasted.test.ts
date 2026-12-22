import { describe, expect, it } from 'vitest';
import { parsePasted } from './pasted';
import { EntryKind, Role, countOf } from './turns';

const pairs = (text: string) => parsePasted(text).entries.flatMap((entry) => (entry.kind === EntryKind.Say ? [[entry.role, entry.text]] : []));

describe('parsePasted', () => {
  it('splits a labelled claude.ai or ChatGPT paste', () => {
    const text = 'You: Why is my build slow?\nChatGPT: Check the plugins.\nThey add up.\n\nYou: Which ones?\nChatGPT: Start with images.';

    expect(pairs(text)).toEqual([
      [Role.User, 'Why is my build slow?'],
      [Role.Assistant, 'Check the plugins.\nThey add up.'],
      [Role.User, 'Which ones?'],
      [Role.Assistant, 'Start with images.']
    ]);
  });

  it('splits markdown headings', () => {
    const text = '## Human\nHello there\n\n## Claude\nHi!\n';

    expect(pairs(text)).toEqual([
      [Role.User, 'Hello there'],
      [Role.Assistant, 'Hi!']
    ]);
  });

  it('reads a claude.ai export', () => {
    const json = JSON.stringify([{ name: 'Old', updated_at: '2026-01-01', chat_messages: [{ sender: 'human', text: 'old' }] }, { name: 'Pricing page', updated_at: '2026-12-01', chat_messages: [{ sender: 'human', text: 'Draft a pricing page' }, { sender: 'assistant', text: 'Three tiers.' }] }]);
    const parsed = parsePasted(json);

    expect(parsed.title).toBe('Pricing page');
    expect(pairs(json)).toEqual([
      [Role.User, 'Draft a pricing page'],
      [Role.Assistant, 'Three tiers.']
    ]);
  });

  it('reads a ChatGPT export in time order and drops system turns', () => {
    const node = (role: string, parts: string[], at: number) => ({ message: { author: { role }, create_time: at, content: { content_type: 'text', parts } } });
    const json = JSON.stringify([{ title: 'Hero copy', update_time: 5, mapping: { c: node('assistant', ['Try this.'], 3), a: node('system', [''], 1), b: node('user', ['Rewrite my hero'], 2) } }]);

    expect(parsePasted(json).title).toBe('Hero copy');
    expect(pairs(json)).toEqual([
      [Role.User, 'Rewrite my hero'],
      [Role.Assistant, 'Try this.']
    ]);
  });

  it('reads a plain messages array', () => {
    const json = JSON.stringify({ messages: [{ role: 'user', content: 'ping' }, { role: 'assistant', content: [{ type: 'text', text: 'pong' }] }] });

    expect(pairs(json)).toEqual([
      [Role.User, 'ping'],
      [Role.Assistant, 'pong']
    ]);
  });

  it('keeps unlabelled text as user context in pieces', () => {
    const text = `${'a'.repeat(900)}\n\n${'b'.repeat(900)}`;
    const parsed = parsePasted(text);

    expect(countOf(parsed)).toBe(2);
    expect(parsed.entries.every((entry) => entry.kind === EntryKind.Say && entry.role === Role.User)).toBe(true);
  });

  it('returns nothing for empty input', () => {
    expect(countOf(parsePasted('  \n'))).toBe(0);
  });
});
