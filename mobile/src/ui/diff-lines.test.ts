import { describe, expect, it } from 'vitest';
import { changedLines } from './diff-lines';

describe('changedLines', () => {
  it('lists removed then added lines and skips the ones that stay', () => {
    expect(changedLines({ path: 'a.ts', before: 'keep\nold', after: 'keep\nnew' })).toEqual([{ added: false, text: 'old' }, { added: true, text: 'new' }]);
  });

  it('shows a new file as all added', () => {
    expect(changedLines({ path: 'a.ts', before: null, after: 'x' })).toEqual([{ added: true, text: 'x' }]);
  });

  it('stops after eight lines', () => {
    expect(changedLines({ path: 'a.ts', before: null, after: Array.from({ length: 20 }, (_, i) => `l${i}`).join('\n') })).toHaveLength(8);
  });
});
