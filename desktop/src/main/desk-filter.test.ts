import { describe, expect, it } from 'vitest';
import { DeskAct } from '../../../inspect/src/webview/project-menu';
import { emptyFilter, type FilterProject, type NamedSelection } from '../../../inspect/src/webview/project-filter';
import { applyFilterAct, frontOf, recoverProjectFilter } from './desk-filter';

const projects: FilterProject[] = [
  { key: 'tab-1', name: 'shop', folder: '/work/shop', kind: 'open', at: 0 },
  { key: 'tab-2', name: 'blog', folder: '/work/blog', kind: 'open', at: 0 },
  { key: '/work/docs', name: 'docs', folder: '/work/docs', kind: 'recent', at: 5 }
];

const state = (filter = emptyFilter(), selections: NamedSelection[] = []) => ({ filter, selections });

describe('filter actions', () => {
  it('picks one project, toggles another and returns to all', () => {
    const only = applyFilterAct(state(), DeskAct.FilterOnly, 'tab-1', '', projects, () => true)!;
    expect(only.filter.keys).toEqual(['tab-1']);
    expect(only.filter.folders).toEqual(['/work/shop']);

    const toggled = applyFilterAct(state(only.filter), DeskAct.FilterToggle, 'tab-2', '', projects, () => true)!;
    expect(toggled.filter.keys).toEqual(['tab-1', 'tab-2']);

    const all = applyFilterAct(state(toggled.filter), DeskAct.FilterAll, '', '', projects, () => true)!;
    expect(all.filter).toEqual(emptyFilter());
  });

  it('saves, renames, deletes and restores a named selection by folder', () => {
    const picked = state({ keys: ['tab-1', 'tab-2'], folders: ['/work/shop', '/work/blog'], name: null });
    const saved = applyFilterAct(picked, DeskAct.FilterSave, 'work', '', projects, () => true)!;
    expect(saved.selections).toEqual([{ name: 'work', folders: ['/work/shop', '/work/blog'] }]);
    expect(saved.filter.name).toBe('work');

    const renamed = applyFilterAct(saved, DeskAct.FilterRename, 'work', 'studio', projects, () => true)!;
    expect(renamed.selections[0]?.name).toBe('studio');
    expect(renamed.filter.name).toBe('studio');

    const deleted = applyFilterAct(renamed, DeskAct.FilterDelete, 'studio', '', projects, () => true)!;
    expect(deleted.selections).toEqual([]);
    expect(deleted.filter.name).toBeNull();

    const restored = applyFilterAct(deleted, DeskAct.FilterRestore, 'studio', JSON.stringify(['/work/shop', '/work/blog']), projects, () => true)!;
    expect(restored.selections).toEqual([{ name: 'studio', folders: ['/work/shop', '/work/blog'] }]);
  });

  it('resolves a named selection and skips a folder that is gone', () => {
    const named = state(emptyFilter(), [{ name: 'work', folders: ['/work/shop', '/work/gone'] }]);
    const applied = applyFilterAct(named, DeskAct.FilterNamed, 'work', '', projects, (folder) => folder !== '/work/gone')!;

    expect(applied.filter).toEqual({ keys: ['tab-1'], folders: ['/work/shop'], name: 'work' });
  });
});

describe('the project brought in front', () => {
  it('chooses the first open selected project', () => {
    const filter = { keys: ['tab-2', '/work/docs'], folders: ['/work/blog', '/work/docs'], name: null };

    expect(frontOf(filter, projects, (key) => key.startsWith('tab-'), () => true)).toEqual({ kind: 'activate', key: 'tab-2' });
  });

  it('opens the most recent selected project when none is open', () => {
    const filter = { keys: ['/work/docs'], folders: ['/work/docs'], name: null };

    expect(frontOf(filter, projects, () => false, () => true)).toEqual({ kind: 'open', key: '/work/docs', folder: '/work/docs' });
  });

  it('does nothing when all projects are selected', () => {
    expect(frontOf(emptyFilter(), projects, () => false, () => true)).toBeNull();
  });
});

describe('recovering the project selection', () => {
  it('follows saved folders when open project keys move to other projects', () => {
    const moved: FilterProject[] = [
      { key: 'tab-1', name: 'blog', folder: '/work/blog', kind: 'open', at: 0 },
      { key: 'tab-2', name: 'shop', folder: '/work/shop', kind: 'open', at: 0 }
    ];
    const filter = { keys: ['tab-2'], folders: ['/work/blog'], name: null };

    expect(recoverProjectFilter(filter, moved, () => true)).toEqual({ keys: ['tab-1'], folders: ['/work/blog'], name: null });
  });

  it('does not widen the selection to a project that took the saved key', () => {
    const moved: FilterProject[] = [
      { key: 'tab-1', name: 'shop', folder: '/work/shop', kind: 'open', at: 0 },
      { key: 'tab-2', name: 'blog', folder: '/work/blog', kind: 'open', at: 0 }
    ];
    const filter = { keys: ['tab-1'], folders: ['/work/blog'], name: null };

    expect(recoverProjectFilter(filter, moved, () => true)).toEqual({ keys: ['tab-2'], folders: ['/work/blog'], name: null });
  });

  it('keeps the name of a saved selection and drops a folder that is gone', () => {
    const selections: NamedSelection[] = [{ name: 'work', folders: ['/work/shop', '/work/gone'] }];
    const filter = { keys: ['tab-2'], folders: ['/work/shop', '/work/gone'], name: 'work' };

    expect(recoverProjectFilter(filter, projects, (folder) => folder !== '/work/gone', selections)).toEqual({ keys: ['tab-1'], folders: ['/work/shop'], name: 'work' });
  });
});
