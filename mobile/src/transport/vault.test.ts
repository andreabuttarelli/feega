import { describe, expect, it } from 'vitest';
import { sealedShelf, type Files } from './vault';

const disk = () => {
  const held = new Map<string, Uint8Array>();
  const files: Files = {
    read: async (name) => held.get(name) ?? null,
    write: async (name, bytes) => void held.set(name, bytes),
    remove: async (name) => void held.delete(name),
    clear: async () => held.clear()
  };

  return { files, held };
};

const secrets = () => {
  const held = new Map<string, string>();

  return { get: async (key: string) => held.get(key) ?? null, set: async (key: string, value: string) => void held.set(key, value), remove: async (key: string) => void held.delete(key) };
};

describe('what the phone writes to its disk', () => {
  it('is unreadable on disk and readable with the key in the keychain', async () => {
    const { files, held } = disk();
    const keys = secrets();
    await sealedShelf(files, keys).save('chat-a', 'the secret plan');

    expect(Buffer.from(held.get('chat-a')!).toString('latin1')).not.toContain('secret');
    expect(await sealedShelf(files, keys).load('chat-a')).toBe('the secret plan');
    expect(await sealedShelf(files, secrets()).load('chat-a')).toBeNull();
  });

  it('is gone after clearing', async () => {
    const { files, held } = disk();
    const shelf = sealedShelf(files, secrets());
    await shelf.save('chat-a', 'x');
    await shelf.clear();

    expect(held.size).toBe(0);
    expect(await shelf.load('chat-a')).toBeNull();
  });
});
