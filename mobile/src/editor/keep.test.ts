import { describe, expect, it } from 'vitest';
import { Moment, KEEP_HIDDEN_MS, held, kept, nothingHeld, staleIn } from './keep';

const A = { computer: 'mac', project: 'site' };

describe('the editor kept alive behind the chat', () => {
  it('holds the editor of the project that was opened', () => {
    expect(held(nothingHeld, { moment: Moment.Opened, ...A }, 0)).toEqual({ ...A, hiddenAt: null });
  });

  it('hides it on back without freeing it', () => {
    const open = held(nothingHeld, { moment: Moment.Opened, ...A }, 0);

    expect(held(open, { moment: Moment.Hidden }, 10)).toEqual({ ...A, hiddenAt: 10 });
  });

  it('shows the same one again when the project is the same', () => {
    const hidden = { ...A, hiddenAt: 10 };

    expect(held(hidden, { moment: Moment.Opened, ...A }, 20)).toEqual({ ...A, hiddenAt: null });
  });

  it('frees it when another project or computer is opened', () => {
    const hidden = { ...A, hiddenAt: 10 };

    expect(held(hidden, { moment: Moment.Opened, computer: 'mac', project: 'blog' }, 20)).toEqual({ computer: 'mac', project: 'blog', hiddenAt: null });
    expect(held(hidden, { moment: Moment.Opened, computer: 'studio', project: 'site' }, 20)?.computer).toBe('studio');
  });

  it('frees it on a memory warning only while hidden', () => {
    expect(held({ ...A, hiddenAt: 10 }, { moment: Moment.MemoryWarning }, 20)).toBe(nothingHeld);
    expect(held({ ...A, hiddenAt: null }, { moment: Moment.MemoryWarning }, 20)).toEqual({ ...A, hiddenAt: null });
  });

  it('frees it after five minutes hidden and not before', () => {
    const hidden = { ...A, hiddenAt: 1000 };

    expect(held(hidden, { moment: Moment.Tick }, 1000 + KEEP_HIDDEN_MS - 1)).toBe(hidden);
    expect(held(hidden, { moment: Moment.Tick }, 1000 + KEEP_HIDDEN_MS)).toBe(nothingHeld);
  });

  it('says whether a held editor can be shown for a project', () => {
    expect(kept({ ...A, hiddenAt: 10 }, A)).toBe(true);
    expect(kept({ ...A, hiddenAt: 10 }, { computer: 'mac', project: 'blog' })).toBe(false);
    expect(kept(nothingHeld, A)).toBe(false);
  });
});

describe('a kept editor that belongs to a world that is gone', () => {
  const owned = { ...A, owner: 'ana' };

  it('stays while the account and the computer are still there', () => {
    expect(staleIn(owned, { owner: 'ana', computers: ['mac'] })).toBe(false);
  });

  it('is stale after sign out or another account', () => {
    expect(staleIn(owned, { owner: '', computers: ['mac'] })).toBe(true);
    expect(staleIn(owned, { owner: 'bo', computers: ['mac'] })).toBe(true);
  });

  it('is stale when its computer is removed or unpaired', () => {
    expect(staleIn(owned, { owner: 'ana', computers: ['studio'] })).toBe(true);
  });

  it('does not depend on a computer when it is the local development editor', () => {
    expect(staleIn({ computer: 'local', project: 'site', owner: 'ana' }, { owner: 'ana', computers: [] })).toBe(false);
  });
});
