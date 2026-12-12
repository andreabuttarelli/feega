import { describe, expect, it } from 'vitest';
import { CollectionKind, previewFits, canTogglePreview, collectionOf, pagesMatching, previewOf, selectionAfterViews, togglePreview, touchesEntries, type CmsSelection } from './cms';

const page: CmsSelection = { kind: CollectionKind.Pages, route: '/about.html' };
const view: CmsSelection = { kind: CollectionKind.Data, id: 'waitlist' };

describe('cms preview', () => {
  it('is on for a page and off for a data view until chosen otherwise', () => {
    expect(previewOf(page, {})).toBe(true);
    expect(previewOf(view, {})).toBe(false);
  });

  it('follows a choice made for that kind of collection', () => {
    expect(previewOf(page, { [CollectionKind.Pages]: false })).toBe(false);
    expect(previewOf(view, { [CollectionKind.Data]: true })).toBe(true);
  });
});

describe('cms selection', () => {
  it('names the collection of a selection', () => {
    expect(collectionOf(page)).toBe(CollectionKind.Pages);
    expect(collectionOf(view)).toBe(CollectionKind.Data);
  });

  it('keeps an open view that still exists', () => {
    expect(selectionAfterViews(view, ['waitlist', 'posts'], '/')).toEqual(view);
  });

  it('falls back to the current page when the open view is gone', () => {
    expect(selectionAfterViews(view, ['posts'], '/about.html')).toEqual({ kind: CollectionKind.Pages, route: '/about.html' });
  });

  it('keeps a page selection whatever the views say', () => {
    expect(selectionAfterViews(page, [], '/')).toEqual(page);
  });
});

describe('pagesMatching', () => {
  const pages = [
    { route: '/', title: 'Home', current: true, open: '/' },
    { route: '/about.html', title: 'About', current: false, open: '/about.html' }
  ];

  it('keeps every page for an empty search', () => {
    expect(pagesMatching(pages, '  ')).toEqual(pages);
  });

  it('matches the title or the address, ignoring case', () => {
    expect(pagesMatching(pages, 'abo').map((p) => p.title)).toEqual(['About']);
    expect(pagesMatching(pages, 'HOME').map((p) => p.title)).toEqual(['Home']);
  });
});

describe('right toggle', () => {
  const page: CmsSelection = { kind: CollectionKind.Pages, route: '/' };
  const view: CmsSelection = { kind: CollectionKind.Data, id: 'waitlist' };

  it('flips the preview of a page', () => {
    const closed = togglePreview(page, {});

    expect(previewOf(page, closed)).toBe(false);
    expect(previewOf(page, togglePreview(page, closed))).toBe(true);
  });

  it('keeps the choice of pages apart from data views', () => {
    expect(previewOf(view, togglePreview(page, {}))).toBe(false);
  });

  it('is disabled for a data view', () => {
    expect(canTogglePreview(page)).toBe(true);
    expect(canTogglePreview(view)).toBe(false);
  });

  it('leaves the choice alone when disabled', () => {
    const choice = { [CollectionKind.Pages]: false };

    expect(togglePreview(view, choice)).toBe(choice);
  });

  it('keeps a collection of entries selected when the data views change', () => {
    const entries = { kind: CollectionKind.Entries as const, id: 'src/content/blog' };

    expect(selectionAfterViews(entries, [], '/')).toEqual(entries);
    expect(canTogglePreview(entries)).toBe(false);
    expect(previewOf(entries, {})).toBe(false);
  });

  it('knows which changed files can alter a collection', () => {
    expect(touchesEntries('src/content/blog/a.md')).toBe(true);
    expect(touchesEntries('src/content.config.ts')).toBe(true);
    expect(touchesEntries('src/pages/index.astro')).toBe(false);
  });
});

describe('previewFits', () => {
  it('la preview non toglie spazio al form in un pannello stretto', () => {
    expect(previewFits({ width: 760, left: 232 })).toBe(false);
    expect(previewFits({ width: 1000, left: 232 })).toBe(false);
  });

  it('la preview resta quando il form ha il suo spazio', () => {
    expect(previewFits({ width: 1440, left: 232 })).toBe(true);
    expect(previewFits({ width: 1000, left: 0 })).toBe(true);
  });
});
