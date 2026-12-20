import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import PagesList from './PagesList.svelte';
import { ExampleKind, type PageRow } from './pages';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const page = (route: string): PageRow => ({ route, dynamic: false, current: false, kind: ExampleKind.Found, examples: [], notFound: null });

const list = (routes: string[], pagesNav?: { order: string[]; groups: { title: string; routes: string[] }[] }) => {
  mounted = mount(PagesList, { target: document.body, props: { rows: routes.map(page), items: [], open: [], onfolders: () => undefined, onopen: () => undefined, onlibrary: () => undefined, onweb: () => undefined, oncreate: () => undefined, pagesNav } });
  flushSync();
};

const names = () => [...document.querySelectorAll('[role="treeitem"] .tree-name')].map((el) => el.textContent?.trim());
const heads = () => [...document.querySelectorAll('[data-testid="page-group"]')].map((el) => el.textContent);

describe('the pages list with groups', () => {
  it('has no heading without groups', () => {
    list(['/about', '/pricing']);

    expect(heads()).toEqual([]);
    expect(names()).toEqual(['about', 'pricing']);
  });

  it('puts the pages in no group first, then each group under its title, in order', () => {
    list(['/about', '/blog', '/pricing', '/docs'], { order: ['/docs'], groups: [{ title: 'Marketing', routes: ['/pricing', '/blog'] }] });

    expect(heads()).toEqual(['Marketing']);
    expect(names()).toEqual(['docs', 'about', 'pricing', 'blog']);
  });

  it('leaves out a group whose pages are gone', () => {
    list(['/about'], { order: [], groups: [{ title: 'Gone', routes: ['/nope'] }] });

    expect(heads()).toEqual([]);
  });
});
