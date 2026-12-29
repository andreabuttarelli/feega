import { describe, expect, it } from 'vitest';
import { Home, type ProjectRow } from '../projects';
import { hostOfProject, repositoriesOf } from './tablet-home';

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

const chat = (id: string, name: string, updatedAt: number) => ({ id, project: name, updatedAt });
const on = (id: string) => ({ id, online: true });
const off = (id: string) => ({ id, online: false });

describe('hostOfProject', () => {
  it('picks the computer holding the project, not the first one online', () => {
    expect(hostOfProject('shop', [chat('a|1', 'site', 9), chat('b|2', 'shop', 1)], [on('a'), on('b')])).toBe('b');
  });

  it('picks the one used last when several hold it', () => {
    expect(hostOfProject('shop', [chat('a|1', 'shop', 1), chat('b|2', 'shop', 2)], [on('a'), on('b')])).toBe('b');
  });

  it('ignores a computer that only lists the project from elsewhere', () => {
    expect(hostOfProject('shop', [chat('a|away:key:1', 'shop', 1)], [on('a')])).toBe('');
  });

  it('names none while the computer holding it is off', () => {
    expect(hostOfProject('shop', [chat('a|1', 'shop', 1)], [off('a'), on('b')])).toBe('');
  });
});
