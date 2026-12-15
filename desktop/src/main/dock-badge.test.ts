import { describe, expect, it } from 'vitest';
import { badgeCount, dockBadge } from './dock-badge';

describe('badgeCount', () => {
  it('adds pending permissions to the problems of every project', () => {
    expect(badgeCount({ permissions: 2, reports: new Map([['a', 3], ['b', 4]]) })).toBe(9);
  });

  it('is zero when nothing is pending', () => {
    expect(badgeCount({ permissions: 0, reports: new Map() })).toBe(0);
  });
});

describe('dock badge', () => {
  const setup = () => {
    const applied: number[] = [];

    return { applied, badge: dockBadge((count) => void applied.push(count)) };
  };

  it('merges permissions and report problems into one count', () => {
    const t = setup();

    t.badge.permissions(1);
    t.badge.report('a', 3);

    expect(t.applied).toEqual([1, 4]);
  });

  it('replaces a project count instead of stacking it', () => {
    const t = setup();

    t.badge.report('a', 3);
    t.badge.report('a', 2);

    expect(t.applied).toEqual([3, 2]);
  });

  it('drops the problems of a closed project', () => {
    const t = setup();

    t.badge.report('a', 3);
    t.badge.closed('a');

    expect(t.applied).toEqual([3, 0]);
  });
});
