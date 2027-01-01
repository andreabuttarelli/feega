import { describe, expect, it, vi } from 'vitest';
import type { HomeRecent } from './home-bridge';
import { homeMenu } from './home-menu';

const recent = (name: string, exists = true): HomeRecent => ({ dir: `/work/${name}`, name, at: 0, exists });
const ports = () => ({ open: vi.fn(), pickFolder: vi.fn() });

describe('the project menu on the home screen', () => {
  it('still offers a folder on a fresh install', () => {
    const given = ports();
    const groups = homeMenu([], given);

    expect(groups.flat().map((row) => row.label)).toEqual(['open a folder']);
    groups.flat()[0].run();
    expect(given.pickFolder).toHaveBeenCalledOnce();
  });

  it('lists the recent projects that still exist and opens the one picked', () => {
    const given = ports();
    const groups = homeMenu([recent('shop'), recent('gone', false), recent('blog')], given);

    expect(groups.map((group) => group.map((row) => row.label))).toEqual([['shop', 'blog'], ['open a folder']]);
    groups[0][1].run();
    expect(given.open).toHaveBeenCalledWith('/work/blog');
  });
});
