import { describe, expect, it } from 'vitest';
import { Moment } from './keep';
import { Leave, dismiss, keptFor, present, snapshot, tick } from './layer';

const A = { computer: 'mac', project: 'site' };
const mounted = (uri: string) => ({ place: A, uri, origins: [], site: '', props: {}, overlay: null });

describe('the editor layer', () => {
  it('keeps the same web view when the editor is hidden and shown again', () => {
    present(mounted('http://x/a'), true);
    const first = snapshot().key;
    dismiss(Leave.Keep);

    expect(snapshot().visible).toBe(false);
    expect(keptFor(A)).not.toBeNull();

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
    expect(keptFor(A)).toBeNull();
  });

  it('frees at once when asked to', () => {
    present(mounted('http://x/c'), true);
    dismiss(Leave.Free);

    expect(snapshot().mounted).toBeNull();
  });
});
