import { describe, expect, it } from 'vitest';
import { NO_PROJECT, Where, projectDirOf, whereOf } from './project-dir';

const ROOTS = ['/work/app', '/work/landing', '/work/docs'];

describe('projectDirOf', () => {
  it('finds the project folder by its name', () => {
    expect(projectDirOf('landing', ROOTS)).toBe('/work/landing');
  });

  it('answers nothing for a project the host does not serve', () => {
    expect(projectDirOf('shop', ROOTS)).toBeUndefined();
  });

  it('answers nothing when no project is asked for', () => {
    expect(projectDirOf(undefined, ROOTS)).toBeUndefined();
    expect(projectDirOf('', ROOTS)).toBeUndefined();
  });

  it('ignores a trailing slash on the folder', () => {
    expect(projectDirOf('app', ['/work/app/'])).toBe('/work/app/');
  });
});

describe('whereOf', () => {
  it('starts at the workspace root when no project is asked for', () => {
    expect(whereOf(undefined, ROOTS)).toEqual({ kind: Where.Root });
  });

  it('starts in the folder of a project this computer serves', () => {
    expect(whereOf('docs', ROOTS)).toEqual({ kind: Where.Folder, folder: '/work/docs' });
  });

  it('starts in a folder of its own when the person wants no project', () => {
    expect(whereOf(NO_PROJECT, ROOTS, () => '/home/me/Feega')).toEqual({ kind: Where.Folder, folder: '/home/me/Feega' });
  });

  it('refuses a project this computer does not serve instead of starting elsewhere', () => {
    expect(whereOf('shop', ROOTS)).toEqual({ kind: Where.Refused, project: 'shop' });
  });
});
