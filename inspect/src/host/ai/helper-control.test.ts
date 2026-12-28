import { describe, expect, it } from 'vitest';
import { descendantsOf } from './helper-control';

describe('descendants of a chat', () => {
  it('reaches helpers of helpers and leaves other chats alone', () => {
    const all = [{ id: 'p' }, { id: 'a', parent: 'p' }, { id: 'b', parent: 'a' }, { id: 'x', parent: 'q' }];

    expect(descendantsOf(all, 'p').map((each) => each.id)).toEqual(['a', 'b']);
  });
});
