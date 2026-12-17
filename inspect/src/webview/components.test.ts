import { describe, expect, it } from 'vitest';
import type { ComponentRow } from '../host/component-list';
import { ROOT_FOLDER, componentFocus, exampleLabel, folderGroups, keyOfComponent, keyOfFocus } from './components';

const row = (name: string, folder: string, uses = 0): ComponentRow => ({ name, folder, file: `src/${folder}/${name}.svelte`, uses, examples: [] });

const rows = [row('Button', 'lib/ui', 4)];

describe('componentFocus', () => {
  it('carries the props the component should open with', () => {
    expect(componentFocus(rows[0], { kind: 'ghost' }).props).toEqual({ kind: 'ghost' });
  });

  it('opens the component alone, from the top of its file', () => {
    expect(componentFocus(rows[0])).toEqual({ name: 'Button', source: { file: 'src/lib/ui/Button.svelte', line: 1, col: 1 }, index: 0, usage: null, alone: true });
  });
});

describe('exampleLabel', () => {
  it('names a usage by its parent folder, file and line', () => {
    expect(exampleLabel({ file: 'src/routes/wiki/[slug]/+page.svelte', line: 12 })).toBe('[slug]/+page.svelte:12');
  });

  it('keeps a file at the top as it is', () => {
    expect(exampleLabel({ file: 'App.vue', line: 3 })).toBe('App.vue:3');
  });
});

describe('keyOfFocus', () => {
  it('is the key of the component row the focus was opened from', () => {
    expect(keyOfFocus(componentFocus(rows[0]))).toBe(keyOfComponent(rows[0]));
  });
});

describe('folderGroups', () => {
  it('groups components by folder, the root one first, each folder sorted by name', () => {
    const groups = folderGroups([row('Modal', 'lib/ui'), row('Hero', ''), row('Button', 'lib/ui'), row('Nav', 'layout')]);

    expect(groups.map((group) => [group.folder, group.rows.map((r) => r.name)])).toEqual([
      [ROOT_FOLDER, ['Hero']],
      ['layout', ['Nav']],
      ['lib/ui', ['Button', 'Modal']]
    ]);
  });
});
