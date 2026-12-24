import { describe, expect, it } from 'vitest';
import { groupsOf, mismatchLine, type PageTitle } from './page-titles';

const title = (route: string, size: number | null, weight = 600): PageTitle => ({ route, text: route, size, weight: size === null ? null : weight });

describe('page titles', () => {
  it('groups pages by rendered size and weight, the biggest group first', () => {
    const groups = groupsOf([title('/a', 20), title('/b', 30), title('/c', 20)]);

    expect(groups.map((group) => [group.size, group.titles.length])).toEqual([[20, 2], [30, 1]]);
  });

  it('counts the pages outside the biggest group as not matching', () => {
    expect(mismatchLine([title('/a', 20), title('/b', 30), title('/c', 16)])).toBe('2 of 3 page titles do not match');
  });

  it('says nothing when every measured title matches, and skips the unmeasured', () => {
    expect(mismatchLine([title('/a', 20), title('/b', 20), title('/c', null)])).toBeNull();
  });
});
