import { describe, expect, it } from 'vitest';
import { fieldsOf } from '@feega/site-text/fields';
import { Verdict } from '@feega/site-text/match';
import { changesOf, dotsOf, entriesOf, itemsOf, sectionsOf, publishedBy, remoteDrafts, savesOf, setDraft, WAITING_FOR_SITE } from './model';
import { PageStatus } from '../../../inspect/src/host/content/page-status';
import { FormKind } from '../../../inspect/src/webview/page-form';

const FILES = [{ path: 'a.html', text: '<h1>Build faster</h1><p>Welcome to the studio where we make long and thoughtful things for people</p><p>Hi</p><p>Hi</p>' }];
const FIELDS = fieldsOf(['Build faster', 'Welcome to the studio where we make long and thoughtful things for people', 'Hi', 'Hi', 'Ghost'], FILES);

describe('a field published but not yet live', () => {
  const published = [{ original: 'Ghost', text: 'Spirit', by: 'ada', at: '', status: 'published' }];
  const ghost = () => itemsOf(FIELDS, {}, published).find((item) => item.value === 'Ghost')!;

  it('says it waits for the site instead of saying the developer set it', () => {
    expect(ghost()).toMatchObject({ locked: true, lockNote: WAITING_FOR_SITE });
  });

  it('keeps the developer note for a field nobody published', () => {
    expect(itemsOf(FIELDS, {}, []).find((item) => item.value === 'Ghost')!.lockNote).toBeUndefined();
  });

  it('does not wait on a field that can still be edited', () => {
    expect(itemsOf(FIELDS, {}, [{ original: 'Build faster', text: 'x', by: 'ada', at: '', status: 'published' }])[0].lockNote).toBeUndefined();
  });
});

describe('itemsOf translations', () => {
  const field = { id: 'f0', text: 'Hello Anna', template: 'Hello {name}', verdict: 'editable', places: [], note: '', locale: 'en', siblings: [{ locale: 'it', text: 'Ciao {name}', route: '/it' }] } as unknown as Field;

  it('shows a templated message as a template with its locale and siblings', () => {
    const [item] = itemsOf([field], {}, []);

    expect(item.kind).toBe(FormKind.Template);
    expect(item.value).toBe('Hello {name}');
    expect(item.locale).toBe('en');
    expect(item.siblings).toEqual([{ locale: 'it', text: 'Ciao {name}', route: '/it', value: 'Ciao {name}' }]);
  });

  it('keeps the template as the baseline of a draft', () => {
    expect(setDraft([field], {}, 'f0', 'Hello {name}')).toEqual({});
    expect(setDraft([field], {}, 'f0', 'Hi {name}')).toEqual({ f0: 'Hi {name}' });
  });
});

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

  it('names a locale route after its page, not its language', () => {
    expect(entriesOf(['/it', '/it/pricing'], '/it', ['en', 'it']).map((entry) => entry.title)).toEqual(['Home', 'Pricing']);
  });
});

describe('remoteDrafts', () => {
  const remote = [{ original: 'Build faster', text: 'Ship faster', by: 'bea', at: '2026-12-08T10:00:00Z' }];

  it('takes the saved draft of the team for each field it belongs to', () => {
    expect(remoteDrafts(FIELDS, {}, remote, new Set())).toEqual({ f0: 'Ship faster' });
  });

  it('drops a draft that is gone from the server, because someone published or reverted it', () => {
    expect(remoteDrafts(FIELDS, { f0: 'Ship faster' }, [], new Set())).toEqual({});
  });

  it('keeps what the person is saving right now', () => {
    expect(remoteDrafts(FIELDS, { f0: 'Mine' }, remote, new Set(['f0']))).toEqual({ f0: 'Mine' });
  });

  it('keeps a text the person put back to the original while it is saving', () => {
    expect(remoteDrafts(FIELDS, {}, remote, new Set(['f0']))).toEqual({});
  });

  it('applies a shared text to every place', () => {
    expect(remoteDrafts(FIELDS, {}, [{ original: 'Hi', text: 'Hello', by: 'ada', at: '' }], new Set())).toEqual({ f2: 'Hello', f3: 'Hello' });
  });
});

describe('changesOf with who and when', () => {
  it('names the editor and the time of each change', () => {
    const [change] = changesOf(FIELDS, { f0: 'Ship faster' }, [{ original: 'Build faster', text: 'Ship faster', by: 'bea', at: '2026-12-08T10:00:00Z' }]);

    expect(change).toMatchObject({ by: 'bea', time: Date.parse('2026-12-08T10:00:00Z') });
  });
});

describe('publishedBy someone else', () => {
  const done = [{ original: 'Build faster', text: 'Ship faster', by: 'ada', at: '', status: 'published' }];

  it('rebases the field to the published text so the next edit starts from it', () => {
    expect(publishedBy(FIELDS, done)).toEqual([{ id: 'f0', text: 'Ship faster' }]);
  });

  it('ignores a field that already shows the published text', () => {
    expect(publishedBy(FIELDS.map((field) => (field.id === 'f0' ? { ...field, text: 'Ship faster' } : field)), done)).toEqual([]);
  });

  it('takes no published row for a draft', () => {
    expect(remoteDrafts(FIELDS, {}, done, new Set())).toEqual({});
  });
});

describe('form messages', () => {
  const page = { id: 'f0', text: 'Welcome', verdict: Verdict.Editable, places: [{ file: 'a.tsx', occurrence: 0 }], note: '' };
  const form = { id: 'm0', text: 'Name is required', verdict: Verdict.Editable, places: [{ file: 's.ts', occurrence: 0 }], note: '', section: 'Form messages', label: 'Validation message' };

  it('get their own section after the page texts', () => {
    const sections = sectionsOf(itemsOf([form, page], {}));

    expect(sections.map((section) => [section.title, section.items.map((item) => item.label)])).toEqual([
      ['Form messages', ['Validation message']],
      ['Texts', ['Text']]
    ]);
  });

  it('show up in the changes when edited', () => {
    expect(changesOf([form], { m0: 'Say your name' })[0]).toMatchObject({ label: 'Validation message', was: 'Name is required', now: 'Say your name' });
  });
});

describe('savesOf', () => {
  it('a field stays busy until every save of it is done', () => {
    const saves = savesOf();
    saves.start(['f0']);
    saves.start(['f0']);
    saves.done(['f0']);

    expect(saves.ids().has('f0')).toBe(true);

    saves.done(['f0']);

    expect(saves.ids().has('f0')).toBe(false);
  });

  it('says a save started since a read began, so that read is not trusted', () => {
    const saves = savesOf();
    const read = saves.mark();
    saves.start(['f0']);
    saves.done(['f0']);

    expect(saves.startedSince(read)).toBe(true);
    expect(saves.startedSince(saves.mark())).toBe(false);
  });
});
