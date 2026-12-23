// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { dashboardView, HeadActions } from '../../../packages/home-ui/src/home-view';
import { PictureKind } from '../../../packages/home-ui/src/project-picture';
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

it('the corner menu opens without opening the project or copying it', () => {
  const h = host();
  mount([row({})], h);

  document.querySelector<HTMLElement>('.card.account .corner')!.click();

  expect(document.querySelector('.card.account .pop')).not.toBeNull();
  expect(h.openInBrowser).not.toHaveBeenCalled();
  expect(h.clone).not.toHaveBeenCalled();
});

it('get a copy lives in the corner menu and does not open the card', () => {
  const h = host();
  mount([row({})], h);

  document.querySelector<HTMLElement>('.card.account .corner')!.click();
  document.querySelector<HTMLElement>('.card.account .pop button')!.click();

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

it('a card with a picture shows it with the project name as alt text', () => {
  mount([row({ name: 'landing', picture: { url: '/p.jpg', kind: PictureKind.Page } })], host());

  const img = document.querySelector<HTMLImageElement>('.card .shot img')!;

  expect(img.alt).toBe('landing');
  expect(img.style.objectPosition).toBe('top');
});

it('a card without a picture shows the initial of the project', () => {
  mount([row({ name: 'docs' })], host());

  expect(document.querySelector('.card .shot .initial')?.textContent).toBe('D');
  expect(document.querySelector('.card .shot img')).toBeNull();
});

it('a picture that fails to load falls back to the initial', () => {
  mount([row({ name: 'docs', picture: { url: '/missing.jpg', kind: PictureKind.Board } })], host());

  document.querySelector('.card .shot img')!.dispatchEvent(new Event('error'));

  expect(document.querySelector('.card .shot img')).toBeNull();
  expect(document.querySelector('.card .shot .initial')?.textContent).toBe('D');
});
