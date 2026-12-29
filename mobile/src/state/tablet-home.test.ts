import { describe, expect, it } from 'vitest';
import { Home, type ProjectRow } from '../projects';
import { repositoriesOf } from './tablet-home';

const project = (name: string, repo: string | null, usedAt: number): ProjectRow => ({ id: name, name, repo, framework: null, activity: '1m', usedAt, by: null, where: Home.Computer, live: false });

describe('repositoriesOf', () => {
  it('lists each repository once, opened by its latest project', () => {
    const rows = repositoriesOf([project('old', 'ana/site', 1), project('local', null, 3), project('new', 'ana/site', 2), project('shop', 'ana/shop', 4)]);

    expect(rows.map((row) => [row.repo, row.project.name])).toEqual([
      ['ana/shop', 'shop'],
      ['ana/site', 'new']
    ]);
  });
});
