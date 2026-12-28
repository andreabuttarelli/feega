import { describe, expect, it } from 'vitest';
import { Moment } from './keep';
import { Leave, dismiss, freeIf, keptFor, present, snapshot, tick } from './layer';

const A = { computer: 'mac', project: 'site' };
const mounted = (uri: string, epoch = 0) => ({ place: A, owner: 'ana', route: undefined, epoch, uri, origins: [], site: '', props: {}, overlay: null, onEdgeBack: () => undefined });

describe('the editor layer', () => {
  it('keeps listening while the editor screen is open but not ready yet', () => {
    present(mounted('http://x/loading'), false);

    expect(snapshot().attached).toBe(true);
    expect(snapshot().visible).toBe(false);
  });

  it('keeps the same web view when the editor is hidden and shown again', () => {
    present(mounted('http://x/a'), true);
    const first = snapshot().key;
    dismiss(Leave.Keep);

    expect(snapshot().visible).toBe(false);
    expect(snapshot().attached).toBe(false);
    expect(keptFor(A, 'ana')).not.toBeNull();

    present(mounted('http://x/a'), true);

    expect(snapshot().key).toBe(first);
  });

  it('loads a new web view for another address', () => {
    const before = snapshot().key;
    present(mounted('http://x/b'), true);

    expect(snapshot().key).toBe(before + 1);
  });

  it('frees on a memory warning while hidden', () => {
    dismiss(Leave.Keep);
    tick(Moment.MemoryWarning);

    expect(snapshot().mounted).toBeNull();
    expect(keptFor(A, 'ana')).toBeNull();
  });

  it('frees at once when asked to', () => {
    present(mounted('http://x/c'), true);
    dismiss(Leave.Free);

    expect(snapshot().mounted).toBeNull();
  });

  it('does not offer a kept editor to another account', () => {
    present(mounted('http://x/d'), true);
    dismiss(Leave.Keep);

    expect(keptFor(A, 'bo')).toBeNull();
  });

  it('frees at once when its world is gone', () => {
    present(mounted('http://x/e'), true);
    dismiss(Leave.Keep);
    freeIf(() => true);

    expect(snapshot().mounted).toBeNull();
  });

  it('loads again for a new opening of the same address', () => {
    present(mounted('http://x/f', 1), true);
    const key = snapshot().key;
    present(mounted('http://x/f', 2), true);

    expect(snapshot().key).toBe(key + 1);
  });
});
