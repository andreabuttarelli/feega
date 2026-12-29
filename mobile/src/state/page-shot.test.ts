import { describe, expect, it } from 'vitest';
import type { Proposal } from '../transport/types';
import { shotOf } from './page-shot';

const proposal = (id: string, project: string) => ({ id, project }) as Proposal;

describe('the page picture of a project', () => {
  it('is taken from the newest change of that project', () => {
    expect(shotOf([proposal('a', 'site'), proposal('b', 'site'), proposal('c', 'shop')], 'site')).toBe('b');
  });

  it('is none for a project with no change yet', () => {
    expect(shotOf([proposal('c', 'shop')], 'site')).toBeNull();
  });
});
