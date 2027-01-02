import { describe, expect, it } from 'vitest';
import { addSelection, emptyFilter, filterLabelOf, filterOn, inFilter, joinFilter, leaveFilter, namedKeys, removeSelection, renameSelection, resolveNamed, restoreSelection, selectOnly, toggleFilter, waitTip, waitingOutside, type FilterProject } from './project-filter';

const projects: FilterProject[] = [
  { key: 'tab-1', name: 'shop', folder: '/work/shop', kind: 'open', at: 0 },
  { key: 'tab-2', name: 'app', folder: '/work/one/app', kind: 'open', at: 0 },
  { key: '/work/two/app', name: 'app', folder: '/work/two/app', kind: 'recent', at: 10 }
];

describe('the project selection', () => {
  it('is all projects when empty', () => {
    const filter = emptyFilter();

    expect(filterOn(filter)).toBe(false);
    expect(inFilter(filter, 'tab-1')).toBe(true);
    expect(inFilter(filter, '/work/two/app')).toBe(true);
    expect(filterLabelOf(filter, projects)).toBe('all projects');
  });

  it('keeps project keys, never names, when two projects share a name', () => {
    const one = selectOnly(projects[1]!);
    const two = selectOnly(projects[2]!);

    expect(one.keys).toEqual(['tab-2']);
    expect(two.keys).toEqual(['/work/two/app']);
    expect(filterLabelOf(one, projects)).toBe('app');
    expect(filterLabelOf({ keys: ['tab-2', '/work/two/app'], folders: ['/work/one/app', '/work/two/app'], name: null }, projects)).toBe('2 projects');
    expect(inFilter(one, '/work/two/app')).toBe(false);
    expect(inFilter(one, 'tab-2')).toBe(true);
  });

  it('toggles a project on and off with Cmd or the check', () => {
    const first = selectOnly(projects[0]!);
    const added = toggleFilter(first, projects[1]!, projects);

    expect(added.keys).toEqual(['tab-1', 'tab-2']);
    expect(added.folders).toEqual(['/work/shop', '/work/one/app']);
    expect(added.name).toBeNull();

    const removed = toggleFilter(added, projects[0]!, projects);
    expect(removed.keys).toEqual(['tab-2']);
    expect(removed.folders).toEqual(['/work/one/app']);

    const all = toggleFilter(removed, projects[1]!, projects);
    expect(all.keys).toEqual([]);
  });

  it('adds a project brought forward from outside the selection', () => {
    const filter = selectOnly(projects[0]!);
    const joined = joinFilter(filter, projects[1]!, projects);

    expect(joined.keys).toEqual(['tab-1', 'tab-2']);
    expect(joined.folders).toEqual(['/work/shop', '/work/one/app']);
    expect(joined.name).toBeNull();
  });

  it('replaces a recent key when the same folder opens by its own key', () => {
    const filter = { keys: ['tab-1', '/work/two/app'], folders: ['/work/shop', '/work/two/app'], name: null };
    const joined = joinFilter(filter, { key: 'tab-9', name: 'app', folder: '/work/two/app', kind: 'open' }, [...projects, { key: 'tab-9', name: 'app', folder: '/work/two/app', kind: 'open' }]);

    expect(joined.keys).toEqual(['tab-1', 'tab-9']);
    expect(joined.folders).toEqual(['/work/shop', '/work/two/app']);
  });

  it('drops a closed project and goes back to all when nothing is left', () => {
    const filter = { keys: ['tab-1', 'tab-2'], folders: ['/work/shop', '/work/one/app'], name: 'work' };
    const closed = leaveFilter(filter, 'tab-1', projects);

    expect(closed.keys).toEqual(['tab-2']);
    expect(closed.folders).toEqual(['/work/one/app']);
    expect(closed.name).toBeNull();

    const empty = leaveFilter(closed, 'tab-2', projects);
    expect(empty).toEqual(emptyFilter());
    expect(filterOn(empty)).toBe(false);
  });
});

describe('named selections', () => {
  it('saves folders, rejects duplicates without regard to case and keeps names at most 40 characters', () => {
    const picked = { keys: ['tab-1', 'tab-2'], folders: ['/work/shop', '/work/one/app'], name: null };
    const saved = addSelection([], 'Work', picked, projects);

    expect(saved).toEqual([{ name: 'Work', folders: ['/work/shop', '/work/one/app'] }]);
    expect(addSelection(saved!, 'work', picked, projects)).toBeNull();
    expect(addSelection(saved!, 'x'.repeat(41), picked, projects)).toBeNull();
    expect(addSelection(saved!, 'x'.repeat(40), picked, projects)).toHaveLength(2);
  });

  it('resolves by folder and skips a folder that is gone', () => {
    const all = resolveNamed({ name: 'Work', folders: ['/work/shop', '/work/gone'] }, projects, (folder) => folder !== '/work/gone');

    expect(all).toEqual({ keys: ['tab-1'], folders: ['/work/shop'], name: 'Work' });
    expect(namedKeys({ name: 'Work', folders: ['/work/gone'] }, projects, () => false)).toEqual([]);
  });

  it('renames, deletes and restores a named selection', () => {
    const saved = [{ name: 'Work', folders: ['/work/shop'] }];
    const renamed = renameSelection(saved, 'Work', 'work');

    expect(renamed).toEqual([{ name: 'work', folders: ['/work/shop'] }]);
    expect(renameSelection(saved, 'Work', 'other')).toEqual([{ name: 'other', folders: ['/work/shop'] }]);
    expect(removeSelection(saved, 'Work')).toEqual([]);
    expect(restoreSelection(removeSelection(saved, 'Work'), 'Work', ['/work/shop'])).toEqual(saved);
  });
});

describe('waiting chats outside the selection', () => {
  it('counts them and builds the tip', () => {
    const filter = selectOnly(projects[0]!);
    const chats = [
      { project: 'tab-1', state: 'waiting' },
      { project: 'tab-2', state: 'waiting' },
      { project: '/work/two/app', state: 'waiting' },
      { project: 'tab-2', state: 'working' }
    ];

    expect(waitingOutside(filter, chats)).toBe(2);
    expect(waitTip(2)).toBe('2 chats wait in other projects');
    expect(waitTip(1)).toBe('1 chat waits in other projects');
  });
});
