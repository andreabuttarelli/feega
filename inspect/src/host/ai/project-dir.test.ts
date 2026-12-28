import { describe, expect, it } from 'vitest';
import { projectDirOf } from './project-dir';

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
