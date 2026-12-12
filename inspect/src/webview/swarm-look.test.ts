import { describe, expect, it } from 'vitest';
import { inkOf } from './swarm-look';

describe('inkOf', () => {
  it('writes white on the brand orange and blue', () => {
    expect(inkOf('#ff6a1a')).toBe('#fff');
    expect(inkOf('#2f6bff')).toBe('#fff');
  });

  it('writes dark on a light colour', () => {
    expect(inkOf('#ffd9bd')).toBe('#1a1f33');
  });

  it('falls back to white for a colour it cannot read', () => {
    expect(inkOf('orange')).toBe('#fff');
  });
});
