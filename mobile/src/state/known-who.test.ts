import { describe, expect, it } from 'vitest';
import { KnownWho, type WhoStore } from './known-who';

const memory = (): WhoStore & { text: string | null } => ({
  text: null,
  read() {
    return Promise.resolve(this.text);
  },
  write(text: string) {
    this.text = text;

    return Promise.resolve();
  }
});

describe('KnownWho', () => {
  it('gives back the last name seen for a chat', () => {
    const known = new KnownWho(memory());
    known.remember('c1', { name: 'Designer', seed: 'designer' });

    expect(known.of('c1')).toEqual({ name: 'Designer', seed: 'designer' });
  });

  it('knows nothing about an unseen chat', () => {
    expect(new KnownWho(memory()).of('c9')).toBeNull();
  });

  it('survives a reload', async () => {
    const store = memory();
    const first = new KnownWho(store);
    first.remember('c1', { name: 'Designer', seed: 'designer' });
    await first.saved();

    const second = new KnownWho(store);
    await second.load();

    expect(second.of('c1')).toEqual({ name: 'Designer', seed: 'designer' });
  });

  it('ignores a damaged store', async () => {
    const store = memory();
    store.text = '{nope';
    const known = new KnownWho(store);
    await known.load();

    expect(known.of('c1')).toBeNull();
  });

  it('keeps only the newest chats', () => {
    const known = new KnownWho(memory(), 2);
    ['a', 'b', 'c'].forEach((id) => known.remember(id, { name: id, seed: id }));

    expect(known.of('a')).toBeNull();
    expect(known.of('c')).not.toBeNull();
  });
});
