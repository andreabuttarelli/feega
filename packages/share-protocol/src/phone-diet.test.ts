import { describe, expect, it } from 'vitest';
import { PART_CHARS, forPhone } from './phone-diet';

const BIG = 'x'.repeat(200_000);
const tool = (at: number) => ({ kind: 'tool', tool: { id: `t${at}`, title: 'Edit page', status: 'done', kind: 'edit', output: BIG, diffs: [{ path: 'a.ts', before: BIG, after: BIG }] } });
const said = (at: number) => ({ kind: 'agent', text: `answer ${at} ${'word '.repeat(2000)}` });
const record = Array.from({ length: 60 }, (_, at) => (at % 10 === 0 ? tool(at) : said(at)));
const chat = (items: unknown[] = record) => JSON.stringify({ kind: 'ai-chat', chat: 'c', epoch: 'e', seq: 9, items });

const opened = (parts: string[]) => JSON.parse(parts.length === 1 ? parts[0] : parts.map((part) => JSON.parse(part).data).join(''));
const bytes = (parts: string[]) => parts.reduce((sum, part) => sum + new TextEncoder().encode(part).length, 0);

describe('what a phone is sent', () => {
  it('sends a 3 MB chat as its recent part, without the big tool outputs', () => {
    const parts = forPhone(chat(), 'm1');
    const message = opened(parts);

    expect(bytes([chat()])).toBeGreaterThan(3_000_000);
    expect(bytes(parts)).toBeLessThan(120_000);
    expect(message.items).toHaveLength(record.length);
    expect(message.items[0]).toEqual({ kind: 'earlier' });
    expect(message.items.at(-1).kind).toBe('agent');
  });

  it('sends the part before on demand', () => {
    const first = opened(forPhone(chat(), 'm1')).items;
    const from = first.findIndex((item: { kind: string }) => item.kind !== 'earlier');
    const older = opened(forPhone(chat(), 'm2', () => from)).items;

    expect(older[from - 1].kind).not.toBe('earlier');
    expect(older[from]).toEqual({ kind: 'earlier' });
  });

  it('never sends a message a ping cannot pass', () => {
    const parts = forPhone(chat([{ kind: 'agent', text: 'è'.repeat(500_000) }]), 'm3');

    expect(parts.length).toBeGreaterThan(5);
    parts.forEach((part) => expect(new TextEncoder().encode(part).length).toBeLessThan(256 * 1024));
    expect(opened(parts).items[0].text).toHaveLength(500_000);
    expect(PART_CHARS).toBeLessThan(100_000);
  });

  it('slims a change as it slims the chat, and leaves the rest alone', () => {
    const change = opened(forPhone(JSON.stringify({ kind: 'ai-change', chat: 'c', epoch: 'e', change: { at: 0, remove: 0, add: [tool(1)], seq: 2 } }), 'm4'));

    expect(JSON.stringify(change).length).toBeLessThan(1000);
    expect(forPhone('{"kind":"ai-chats","chats":[]}', 'm5')).toEqual(['{"kind":"ai-chats","chats":[]}']);
  });
});
