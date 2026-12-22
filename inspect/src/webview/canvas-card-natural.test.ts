import { describe, expect, it } from 'vitest';
import { statusOf } from './canvas-card';

const ready = { type: 'feega:mount:status', status: 'ready', size: { width: 132, height: 82 } };

describe('what a mounted component says about its own size', () => {
  it('passes on the size it measures without the canvas padding', () => {
    expect(statusOf({ ...ready, natural: { width: 100, height: 50 } })).toMatchObject({ kind: 'ready', natural: { width: 100, height: 50 } });
  });

  it('has none when the page does not say', () => {
    expect(statusOf(ready)).not.toHaveProperty('natural');
  });

  it('ignores a size that is not a pair of numbers', () => {
    expect(statusOf({ ...ready, natural: { width: 'wide' } } as never)).not.toHaveProperty('natural');
  });
});
