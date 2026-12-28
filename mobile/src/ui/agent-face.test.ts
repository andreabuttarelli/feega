import { describe, expect, it } from 'vitest';
import { color } from '../theme';
import { FACES, arcPath, decalTransform, inkOn, lookOf } from './agent-face';

describe('agent face', () => {
  it('gives the same agent the same look every time', () => {
    expect(lookOf('claude')).toEqual(lookOf('claude'));
  });

  it('paints only in the brand colours', () => {
    const fills = ['claude', 'codex', 'gemini', 'cursor', 'a', 'b', 'c'].map((seed) => lookOf(seed).fill);
    fills.forEach((fill) => expect([color.primary, color.agentBlue]).toContain(fill));
  });

  it('centres a decal that sits on the middle of the ball', () => {
    expect(decalTransform(0, 0)).toBe('matrix(1 0 0 1 20 20)');
  });

  it('draws a smile bending down and happy eyes bending up', () => {
    expect(arcPath({ w: 12, h: 3.4 })).toBe('M -6 -1.7 Q 0 3.74 6 -1.7');
    expect(arcPath({ w: 8, h: 4, up: true })).toBe('M -4 2 Q 0 -4.4 4 2');
  });

  it('writes in dark ink on a light ball only', () => {
    expect(inkOn('#fdba74')).toBe('#111111');
    expect(inkOn(color.primary)).toBe('#ffffff');
  });
});

describe('expressions', () => {
  it('has the fourteen of the desktop avatar', () => {
    expect(Object.keys(FACES)).toHaveLength(14);
  });
});
