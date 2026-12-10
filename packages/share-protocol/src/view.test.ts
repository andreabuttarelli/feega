import { describe, expect, it } from 'vitest';
import { ViewKind, viewOf } from './view';

const page = { route: '/pricing', kind: ViewKind.Page, size: 'phone', scheme: 'dark' };

describe('viewOf', () => {
  it('keeps a page view', () => {
    expect(viewOf(page)).toEqual(page);
  });

  it('keeps a focused component by name and relative file', () => {
    const view = { route: '/', kind: ViewKind.Component, component: { name: 'Button', file: 'src/Button.svelte' } };

    expect(viewOf(view)).toEqual(view);
  });

  it('drops a component whose file is a local path', () => {
    for (const file of ['/Users/ada/app/Button.svelte', 'C:\\app\\Button.svelte', '../Button.svelte', 'a/../../b.svelte']) {
      expect(viewOf({ route: '/', kind: ViewKind.Component, component: { name: 'Button', file } })?.component).toBeUndefined();
    }
  });

  it('rejects a route that is not a path on the app', () => {
    for (const route of ['https://evil.co/', '//evil.co', 'pricing', 5]) {
      expect(viewOf({ ...page, route })).toBeNull();
    }
  });

  it('rejects an unknown kind and non-objects', () => {
    expect(viewOf({ ...page, kind: 'x' })).toBeNull();
    expect(viewOf(null)).toBeNull();
    expect(viewOf('page')).toBeNull();
  });

  it('drops a scheme or width that is out of range', () => {
    expect(viewOf({ ...page, scheme: 'sepia', width: 5 })).toEqual({ route: '/pricing', kind: ViewKind.Page, size: 'phone' });
  });

  it('keeps only known fields', () => {
    expect(viewOf({ ...page, cwd: '/Users/ada' })).toEqual(page);
  });
});
