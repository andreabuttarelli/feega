import { describe, expect, it } from 'vitest';
import { fieldsOf } from '@feega/site-text/fields';
import { changesOf, dotsOf, entriesOf, itemsOf, setDraft } from './model';
import { PageStatus } from '../../../inspect/src/host/content/page-status';
import { FormKind } from '../../../inspect/src/webview/page-form';

const FILES = [{ path: 'a.html', text: '<h1>Build faster</h1><p>Welcome to the studio where we make long and thoughtful things for people</p><p>Hi</p><p>Hi</p>' }];
const FIELDS = fieldsOf(['Build faster', 'Welcome to the studio where we make long and thoughtful things for people', 'Hi', 'Hi', 'Ghost'], FILES);

describe('itemsOf', () => {
  it('turns fields into form items, long texts into areas and locked ones into locked items', () => {
    const items = itemsOf(FIELDS, { f0: 'Ship faster' });

    expect(items[0]).toMatchObject({ key: 'f0', value: 'Ship faster', kind: FormKind.Short, locked: false });
    expect(items[1].kind).toBe(FormKind.Long);
    expect(items[4]).toMatchObject({ locked: true, value: 'Ghost' });
  });
});

describe('setDraft', () => {
  it('changes every place of a shared text at once', () => {
    expect(setDraft(FIELDS, {}, 'f2', 'Hello')).toEqual({ f2: 'Hello', f3: 'Hello' });
  });

  it('drops the draft when the text goes back to the original', () => {
    expect(setDraft(FIELDS, { f0: 'Ship faster' }, 'f0', 'Build faster')).toEqual({});
  });

  it('ignores locked fields', () => {
    expect(setDraft(FIELDS, {}, 'f4', 'Boo')).toEqual({});
  });
});

describe('changesOf and dotsOf', () => {
  it('lists one change per text and marks the page as draft', () => {
    const drafts = setDraft(FIELDS, {}, 'f2', 'Hello');

    expect(changesOf(FIELDS, drafts)).toEqual([{ id: 'f2', label: 'Text', group: 'Hi', type: 'text', file: 'a.html', was: 'Hi', now: 'Hello' }]);
    expect(dotsOf(new Set(['/']), new Set(['/']))).toEqual({ '/': PageStatus.Draft });
  });

  it('marks a sent page as published and a clean one as nothing', () => {
    expect(dotsOf(new Set(), new Set(['/']))).toEqual({ '/': PageStatus.Published });
    expect(dotsOf(new Set(), new Set())).toEqual({});
  });
});

describe('entriesOf', () => {
  it('titles routes and keeps them openable', () => {
    expect(entriesOf(['/', '/about-us'], '/')).toEqual([
      { route: '/', title: 'Home', current: true, open: '/' },
      { route: '/about-us', title: 'About us', current: false, open: '/about-us' }
    ]);
  });
});
