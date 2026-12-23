import { describe, expect, it } from 'vitest';
import { Verdict } from '../transport/types';
import { Pending, type PendingStore } from './pending';

const memory = (): PendingStore & { held: string | null } => {
  const store = { held: null as string | null, load: async () => store.held, save: async (text: string) => void (store.held = text) };

  return store;
};

describe('the pending decisions', () => {
  it('survive a restart of the app', async () => {
    const store = memory();
    const first = await Pending.open(store);
    first.add('a', Verdict.Accept);
    first.add('b', Verdict.Discard);
    await first.saved();

    const second = await Pending.open(store);

    expect(second.all()).toEqual([{ id: 'a', verdict: Verdict.Accept }, { id: 'b', verdict: Verdict.Discard }]);
  });

  it('forget a decision once it is settled', async () => {
    const pending = await Pending.open(memory());
    pending.add('a', Verdict.Accept);
    pending.remove('a');

    expect(pending.all()).toEqual([]);
  });

  it('keep one decision per card', async () => {
    const pending = await Pending.open(memory());
    pending.add('a', Verdict.Accept);
    pending.add('a', Verdict.Discard);

    expect(pending.all()).toEqual([{ id: 'a', verdict: Verdict.Discard }]);
  });

  it('open empty when the saved copy is damaged', async () => {
    const store = memory();
    store.held = '{nope';

    expect((await Pending.open(store)).all()).toEqual([]);
  });
});
