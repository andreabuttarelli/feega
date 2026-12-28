import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { phoneScopeLimit, type PhoneScope } from './phone-scope';

const project = () => {
  const base = mkdtempSync(join(tmpdir(), 'phone-scope-'));
  const root = join(base, 'site');
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src', 'a.ts'), 'a');
  writeFileSync(join(root, '.env'), 'KEY=1');
  writeFileSync(join(base, 'outside.txt'), 'x');
  symlinkSync(join(base, 'outside.txt'), join(root, 'src', 'link.txt'));
  symlinkSync(join(root, '.env'), join(root, 'src', 'innocent.txt'));
  symlinkSync(base, join(root, 'up'));

  return root;
};

const scope = (root: string): PhoneScope => ({ root, ownsChat: (id) => id === 'mine', sees: async () => true, decided: async (id) => id === 'accepted', names: (chat, path) => chat === 'mine' && path === 'out/logo.svg', offers: async (agent, slug) => agent === 'claude' && (slug === null || slug === 'designer') });

const refuses = async (root: string, message: Record<string, unknown>) => (await phoneScopeLimit(message, scope(root))) !== null;

const sendFile = (path: string) => ({ kind: 'ai-send', text: 'look', chat: 'mine', files: [{ name: 'f', path }] });

describe('a file the phone asks to see', () => {
  const ask = (chat: string, path: string) => ({ kind: 'phone-file', chat, path, rid: 'r1' });

  it('lets through a path a reply of that chat named', async () => {
    expect(await refuses(project(), ask('mine', 'out/logo.svg'))).toBe(false);
  });

  it('refuses a path nobody named', async () => {
    expect(await refuses(project(), ask('mine', 'src/a.ts'))).toBe(true);
  });

  it('refuses a path named in a chat that is not this one', async () => {
    expect(await refuses(project(), ask('theirs', 'out/logo.svg'))).toBe(true);
  });
});

describe('an undo from the phone', () => {
  it('reaches a proposal somebody decided, and no other', async () => {
    expect(await refuses(project(), { kind: 'proposal-undo', id: 'accepted' })).toBe(false);
    expect(await refuses(project(), { kind: 'proposal-undo', id: 'still-ready' })).toBe(true);
  });
});

describe('what a phone may reach in the project', () => {
  it('lets a message to one of the project chats through', async () => {
    expect(await refuses(project(), { kind: 'ai-send', text: 'hi', chat: 'mine' })).toBe(false);
  });

  it('refuses a chat that is not in this project', async () => {
    const root = project();

    expect(await refuses(root, { kind: 'ai-send', text: 'hi', chat: 'theirs' })).toBe(true);
    expect(await refuses(root, { kind: 'ai-delete', chat: 'theirs' })).toBe(true);
    expect(await refuses(root, { kind: 'ai-rename', chat: 'theirs', title: 'x' })).toBe(true);
    expect(await refuses(root, { kind: 'ai-queue-edit', chat: 'theirs', id: 'q', text: 'x' })).toBe(true);
  });

  it('needs a chat to delete or rename', async () => {
    const root = project();

    expect(await refuses(root, { kind: 'ai-delete' })).toBe(true);
    expect(await refuses(root, { kind: 'ai-rename', title: 'x' })).toBe(true);
  });

  it('attaches a file that is in the project', async () => {
    expect(await refuses(project(), sendFile('src/a.ts'))).toBe(false);
  });

  it('refuses a file that is not there', async () => {
    expect(await refuses(project(), sendFile('src/none.ts'))).toBe(true);
  });

  it('refuses a symlink that leaves the project', async () => {
    const root = project();

    expect(await refuses(root, sendFile('src/link.txt'))).toBe(true);
    expect(await refuses(root, sendFile('up/outside.txt'))).toBe(true);
  });

  it('refuses a symlink that points at a secret inside the project', async () => {
    expect(await refuses(project(), sendFile('src/innocent.txt'))).toBe(true);
  });
});

describe('a switch of agent the phone asks for', () => {
  const ask = (fields: Record<string, unknown>) => ({ kind: 'ai-switch', chat: 'mine', agent: 'claude', ...fields });

  it('lets through an agent the computer offers in a chat of this project', async () => {
    expect(await refuses(project(), ask({}))).toBe(false);
    expect(await refuses(project(), ask({ slug: 'designer' }))).toBe(false);
  });

  it('refuses a chat that is not of this project', async () => {
    expect(await refuses(project(), ask({ chat: 'theirs' }))).toBe(true);
  });

  it('refuses a message that names no chat', async () => {
    expect(await refuses(project(), { kind: 'ai-switch', agent: 'claude' })).toBe(true);
  });

  it('refuses a provider the computer does not offer', async () => {
    expect(await refuses(project(), ask({ agent: 'codex' }))).toBe(true);
  });

  it('refuses a team agent the computer does not offer', async () => {
    expect(await refuses(project(), ask({ slug: 'ghost' }))).toBe(true);
  });
});
