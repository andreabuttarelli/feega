import { describe, expect, it } from 'vitest';
import { phoneLimit, type PhoneScope } from './phone-limits';

const scope: PhoneScope = { root: '/work/site', ownsChat: (id) => id === 'mine' };

const refused = (message: Record<string, unknown>) => phoneLimit(message, scope) !== null;

describe('what a phone message may carry', () => {
  it('lets a message to one of the project chats through', () => {
    expect(refused({ kind: 'ai-send', text: 'hi', context: null, images: [], chat: 'mine' })).toBe(false);
  });

  it('refuses a chat that is not in this project', () => {
    expect(refused({ kind: 'ai-send', text: 'hi', context: null, images: [], chat: 'theirs' })).toBe(true);
    expect(refused({ kind: 'ai-delete', chat: 'theirs' })).toBe(true);
    expect(refused({ kind: 'ai-rename', chat: 'theirs', title: 'x' })).toBe(true);
    expect(refused({ kind: 'ai-queue-edit', chat: 'theirs', id: 'q', text: 'x' })).toBe(true);
  });

  it('needs a chat to delete or rename', () => {
    expect(refused({ kind: 'ai-delete' })).toBe(true);
    expect(refused({ kind: 'ai-rename', title: 'x' })).toBe(true);
  });

  it('keeps a rename short and not empty', () => {
    expect(refused({ kind: 'ai-rename', chat: 'mine', title: '   ' })).toBe(true);
    expect(refused({ kind: 'ai-rename', chat: 'mine', title: 'x'.repeat(500) })).toBe(true);
    expect(refused({ kind: 'ai-rename', chat: 'mine', title: 'Pricing' })).toBe(false);
  });

  it('attaches project files by path only, and only inside the project', () => {
    const send = (files: unknown) => refused({ kind: 'ai-send', text: 'look', context: null, images: [], chat: 'mine', files });

    expect(send([{ name: 'a.ts', path: 'src/a.ts' }])).toBe(false);
    expect(send([{ name: 'a.ts', path: '/work/site/src/a.ts' }])).toBe(false);
    expect(send([{ name: 'passwd', path: '/etc/passwd' }])).toBe(true);
    expect(send([{ name: 'k', path: '../secrets/k' }])).toBe(true);
    expect(send([{ name: 'k', path: 'src/../../k' }])).toBe(true);
    expect(send([{ name: 'sneaky', path: '/work/site/../other/x' }])).toBe(true);
    expect(send([{ name: 'a.bin', data: 'AAAA' }])).toBe(true);
  });

  it('allows at most ten files', () => {
    const files = Array.from({ length: 11 }, (_, n) => ({ name: `f${n}`, path: `f${n}` }));

    expect(refused({ kind: 'ai-send', text: 'x', context: null, images: [], files })).toBe(true);
  });

  it('sends no images yet', () => {
    expect(refused({ kind: 'ai-send', text: 'x', context: null, images: [{ data: 'AA' }] })).toBe(true);
  });

  it('reads board lists only', () => {
    expect(refused({ kind: 'boards', id: 1, ask: { op: 'list' } })).toBe(false);
    expect(refused({ kind: 'boards', id: 1, ask: { op: 'delete', board: 'a' } })).toBe(true);
    expect(refused({ kind: 'boards', id: 1, ask: { op: 'add', board: 'a', item: {} } })).toBe(true);
  });

  it('imports a conversation by source and id, nothing else', () => {
    expect(refused({ kind: 'import-session', source: 'claude-code', id: 'abc-123', picked: null })).toBe(false);
    expect(refused({ kind: 'import-session', source: 'bash', id: 'abc', picked: null })).toBe(true);
    expect(refused({ kind: 'import-session', source: 'claude-code', id: '../../etc', picked: null })).toBe(true);
    expect(refused({ kind: 'import-session', source: 'claude-code', id: 'x'.repeat(300), picked: null })).toBe(true);
  });

  it('searches files with a short text', () => {
    expect(refused({ kind: 'files-find', query: 'pric' })).toBe(false);
    expect(refused({ kind: 'files-find', query: 'x'.repeat(300) })).toBe(true);
    expect(refused({ kind: 'files-find', query: 4 })).toBe(true);
  });

  it('lets a kind without content rules pass', () => {
    expect(refused({ kind: 'ai-list' })).toBe(false);
  });
});
