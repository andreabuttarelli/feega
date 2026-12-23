// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { dashboardView, HeadActions } from '../../../packages/home-ui/src/home-view';
import { FolderEntry, HomeAction, type HomeHost, type HomeRow } from '../../../packages/home-ui/src/host';

const row = (over: Partial<HomeRow>): HomeRow => ({ name: 'docs', dir: null, at: Date.now(), projectId: 'p1', action: HomeAction.OpenInBrowser, browserUrl: null, cloneUrl: 'x', lines: [], active: false, ...over });
const host = (): HomeHost => ({ titlebarInset: 0, open: vi.fn(async () => {}), pickFolder: vi.fn(async () => {}), pickParent: vi.fn(async () => null), create: vi.fn(async () => {}), openInBrowser: vi.fn(async () => {}), clone: vi.fn(async () => {}) });
const options = { kicker: 'k', lead: null, folder: FolderEntry.Native, actions: HeadActions.Hidden };

const mount = (rows: HomeRow[], h: HomeHost) => {
  document.body.replaceChildren(dashboardView({ rows, documents: '' }, h, { newProject: () => {}, home: () => {} }, options).build());
};

beforeEach(() => document.body.replaceChildren());

it('a click anywhere on an account card opens it', () => {
  const h = host();
  mount([row({})], h);

  document.querySelector<HTMLElement>('.card.account .path')!.click();

  expect(h.openInBrowser).toHaveBeenCalledWith('p1');
});

it('get a copy does not open the card', () => {
  const h = host();
  mount([row({})], h);

  document.querySelector<HTMLElement>('.card.account .corner')!.click();

  expect(h.clone).toHaveBeenCalledWith('p1');
  expect(h.openInBrowser).not.toHaveBeenCalled();
});

it('Enter on an account card opens it', () => {
  const h = host();
  mount([row({})], h);

  document.querySelector('.card.account')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

  expect(h.openInBrowser).toHaveBeenCalledWith('p1');
});

it('Enter on get a copy does not open the card', () => {
  const h = host();
  mount([row({})], h);

  document.querySelector('.card.account .corner')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

  expect(h.openInBrowser).not.toHaveBeenCalled();
});

it('a click on a local card opens the folder', () => {
  const h = host();
  mount([row({ dir: '/code/shop', projectId: null, action: HomeAction.OpenLocal })], h);

  document.querySelector<HTMLElement>('.card:not(.open) .name')!.click();

  expect(h.open).toHaveBeenCalledWith('/code/shop');
});
