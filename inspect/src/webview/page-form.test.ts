import { describe, expect, it } from 'vitest';
import { Editability } from '../host/content/editability';
import type { Probe } from '../host/content/agency-types';
import { FieldType, Input } from '../host/content/field-types';
import type { FieldView } from '../host/content/content-state';
import { FormKind, Lock, Patch, Viewer, fieldItems, formItems, sectionsOf, type FormItem } from './page-form';
import type { Seen } from '../messages';
import { OutlineKind, type OutlineItem } from './content-outline';

const at = (line: number) => ({ file: 'index.html', line, col: 1 });
const item = (line: number, tag: string, kind: OutlineKind, label = tag): OutlineItem => ({ source: at(line), tag, label, kind, depth: 0 });
const key = (line: number) => `index.html:${line}:1`;
const probe = (line: number, tag: string, rest: Partial<Probe> = {}): Probe => ({ at: key(line), tag, editability: Editability.Text, hint: null, ...rest });

describe('formItems', () => {
  const outline = [item(1, 'h1', OutlineKind.Heading), item(2, 'p', OutlineKind.Text), item(3, 'img', OutlineKind.Media), item(4, 'a', OutlineKind.Action), item(5, 'p', OutlineKind.Text)];
  const probes = {
    [key(1)]: probe(1, 'h1', { text: 'Plan your launch' }),
    [key(2)]: probe(2, 'p', { text: 'Short lead' }),
    [key(3)]: probe(3, 'img', { editability: Editability.Media, src: '/hero.svg', alt: 'A board' }),
    [key(4)]: probe(4, 'a', { text: 'Start' }),
    [key(5)]: probe(5, 'p', { editability: Editability.CodeText, hint: 'Set by the developer' })
  };

  it('turns each probed element into a field with a plain label and its kind', () => {
    const items = formItems(outline, probes);

    expect(items.map((i) => [i.label, i.kind, i.value])).toEqual([
      ['Title', FormKind.Short, 'Plan your launch'],
      ['Paragraph', FormKind.Long, 'Short lead'],
      ['Image', FormKind.Image, '/hero.svg'],
      ['Button or link', FormKind.Short, 'Start'],
      ['Paragraph', FormKind.Long, '']
    ]);
  });

  it('names a section with the full text of its heading', () => {
    const long = { ...probes, [key(1)]: probe(1, 'h1', { text: 'A heading that is far longer than a layer name' }) };

    expect(formItems(outline, long)[1].section).toBe('A heading that is far longer than a layer name');
  });

  it('patches the text of an editable item and nothing the developer controls', () => {
    expect(formItems(outline, probes).map((i) => i.patch)).toEqual([Patch.Text, Patch.Text, Patch.Text, Patch.Text, Patch.None]);
  });

  it('marks what the developer controls as locked and keeps it', () => {
    expect(formItems(outline, probes).map((i) => i.locked)).toEqual([false, false, false, false, true]);
  });

  it('skips what is not probed yet or cannot be edited', () => {
    const none = { ...probes, [key(2)]: probe(2, 'p', { editability: Editability.None }) };
    delete (none as Record<string, Probe>)[key(4)];

    expect(formItems(outline, none).map((i) => i.at)).toEqual([key(1), key(3), key(5)]);
  });

  it('skips text that is only a space or an entity', () => {
    const blank = { ...probes, [key(2)]: probe(2, 'p', { text: '&nbsp;' }) };

    expect(formItems(outline, blank).map((i) => i.at)).not.toContain(key(2));
  });

  it('keeps the alternative text and the project pictures of an image', () => {
    const image = formItems(outline, { ...probes, [key(3)]: { ...probes[key(3)], choices: ['/a.svg'] } }).find((i) => i.kind === FormKind.Image);

    expect(image?.alt).toBe('A board');
    expect(image?.choices).toEqual(['/a.svg']);
  });
});

describe('sectionsOf', () => {
  const field = (at: string, section: string): FormItem => ({ at, section, label: 'x', kind: FormKind.Short, value: '', locked: false, key: at, tag: 'p', patch: Patch.Text });

  it('groups items under the heading that opens them, in page order', () => {
    const sections = sectionsOf([field('a', 'Plan your launch'), field('b', 'Plan your launch'), field('c', 'Pricing')]);

    expect(sections.map((s) => [s.title, s.items.length])).toEqual([['Plan your launch', 2], ['Pricing', 1]]);
  });
});

describe('formItems with a repeated source', () => {
  it('lists an element once when a loop renders it several times', () => {
    const outline = [item(1, 'a', OutlineKind.Action), item(1, 'a', OutlineKind.Action), item(1, 'a', OutlineKind.Action)];
    const items = formItems(outline, { [key(1)]: probe(1, 'a', { text: 'Pricing' }) });

    expect(items.map((i) => i.key)).toEqual([key(1)]);
  });
});

describe('fieldItems', () => {
  const field = (id: string, input: Input, group: string, at: string, rest: Partial<FieldView> = {}): FieldView => ({ id, label: id, group, type: FieldType.Text, input, value: `v-${id}`, at, ...rest });
  const fields = [field('hero.title', Input.Line, 'Hero', 'index.html:12:7'), field('hero.lead', Input.Area, 'Hero', 'index.html:13:7'), field('hero.img', Input.Image, 'Hero', 'index.html:14:7', { choices: ['/a.svg'] }), field('about.title', Input.Line, 'About', 'about.html:3:3')];

  it('shows the declared fields of one page, grouped by what the agency named them', () => {
    const items = fieldItems(fields, (file) => file === 'index.html');

    expect(items.map((i) => [i.field, i.kind, i.section, i.value])).toEqual([
      ['hero.title', FormKind.Short, 'Hero', 'v-hero.title'],
      ['hero.lead', FormKind.Long, 'Hero', 'v-hero.lead'],
      ['hero.img', FormKind.Image, 'Hero', 'v-hero.img']
    ]);
    expect(items[2].choices).toEqual(['/a.svg']);
  });

  it('never locks a declared field', () => {
    expect(fieldItems(fields, (file) => file === 'about.html').map((i) => i.locked)).toEqual([false]);
  });
});

describe('what typing patches in the preview', () => {
  it('patches text fields and never a link, whose text is not what is typed', () => {
    const fields: FieldView[] = [
      { id: 'a', label: 'A', group: 'G', type: FieldType.Text, input: Input.Line, value: '', at: 'index.html:1:1' },
      { id: 'b', label: 'B', group: 'G', type: FieldType.Link, input: Input.Url, value: '', at: 'index.html:2:1' }
    ];

    expect(fieldItems(fields, () => true).map((i) => i.patch)).toEqual([Patch.Text, Patch.None]);
  });
});

describe('formItems with languages and formats', () => {
  const outline = [item(1, 'h1', OutlineKind.Heading), item(2, 'p', OutlineKind.Text), item(3, 'p', OutlineKind.Text)];
  const translation = { key: 'Hero.title', locale: 'it', file: 'messages/it.json', value: 'Pianifica il lancio', locales: ['en', 'it'], template: false, row: '|Hero.title', siblings: [{ locale: 'en', value: 'Plan your launch' }] };
  const format = { description: 'price · EUR · it', kind: 'currency' as const, locale: null, currency: 'EUR', value: '1299', options: { style: 'currency', currency: 'EUR' } };

  it('shows the active language of a translated text and the other languages under it', () => {
    const [shown] = formItems(outline, { [key(1)]: probe(1, 'h1', { text: 'Pianifica il lancio', translation }) });

    expect(shown).toMatchObject({ locale: 'it', row: '|Hero.title', value: 'Pianifica il lancio', locked: false, siblings: [{ locale: 'en', value: 'Plan your launch' }] });
  });

  it('opens a text with placeholders as a template the user can edit', () => {
    const [shown] = formItems(outline, { [key(1)]: probe(1, 'h1', { editability: Editability.CodeText, hint: 'placeholders', translation: { ...translation, template: true, value: 'Ciao {name}' } }) });

    expect(shown).toMatchObject({ kind: FormKind.Template, value: 'Ciao {name}', locked: false, patch: Patch.Text });
  });

  it('shows a formatted value by what it is and edits the literal under it', () => {
    const [shown] = formItems(outline, { [key(2)]: probe(2, 'p', { text: '1299', format }) });

    expect(shown).toMatchObject({ label: 'price · EUR · it', kind: FormKind.Short, value: '1299', locked: false, patch: Patch.Format });
  });

  it('keeps a text with no language and no format as before', () => {
    const [shown] = formItems(outline, { [key(3)]: probe(3, 'p', { text: 'Plain' }) });

    expect(shown.locale).toBeUndefined();
    expect(shown.siblings).toBeUndefined();
    expect(shown.patch).toBe(Patch.Text);
  });
});

describe('hidden fields', () => {
  const shown: Seen = { display: 'block', visibility: 'visible', width: 120, height: 20, ariaHidden: false, text: 'Back to top' };
  const outline = (seen: Seen): OutlineItem[] => [{ ...item(1, 'p', OutlineKind.Text), seen }];
  const probes = { [key(1)]: probe(1, 'p', { text: 'Back to top' }) };

  it('lists a field that is on the page', () => {
    expect(formItems(outline(shown), probes)).toHaveLength(1);
  });

  it('lists a field whose live data is unknown', () => {
    expect(formItems([item(1, 'p', OutlineKind.Text)], probes)).toHaveLength(1);
  });

  it.each([
    ['display none', { display: 'none' }],
    ['visibility hidden', { visibility: 'hidden' }],
    ['no width', { width: 0 }],
    ['no height', { height: 0 }],
    ['aria-hidden', { ariaHidden: true }]
  ])('does not list a field with %s', (_name, change) => {
    expect(formItems(outline({ ...shown, ...change }), probes)).toEqual([]);
  });

  it('lists a field that has no box of its own but shows its children', () => {
    expect(formItems(outline({ ...shown, display: 'contents', width: 0, height: 0 }), probes)).toHaveLength(1);
  });

  it('keeps a visible locked field', () => {
    const locked = { [key(1)]: probe(1, 'p', { editability: Editability.CodeText, hint: 'Set by the developer' }) };

    expect(formItems(outline(shown), locked)[0].locked).toBe(true);
  });
});

describe('locked fields', () => {
  const seen = (text: string, src?: string): Seen => ({ display: 'block', visibility: 'visible', width: 120, height: 20, ariaHidden: false, text, ...(src && { src }) });
  const locked = (line: number, tag: string, rest: Partial<Probe> = {}) => ({ [key(line)]: probe(line, tag, { editability: tag === 'img' ? Editability.CodeMedia : Editability.CodeText, hint: 'Set by the developer', ...rest }) });

  it('shows the text the page renders, read only', () => {
    const [field] = formItems([{ ...item(1, 'p', OutlineKind.Text), seen: seen('click any element of your running app') }], locked(1, 'p'));

    expect(field.value).toBe('click any element of your running app');
    expect(field.locked).toBe(true);
    expect(field.patch).toBe(Patch.None);
  });

  it('shows the picture the page renders', () => {
    const [field] = formItems([{ ...item(1, 'img', OutlineKind.Media), seen: seen('', '/hero.svg') }], locked(1, 'img'));

    expect(field.value).toBe('/hero.svg');
  });

  it('does not list a locked element that renders no text', () => {
    expect(formItems([{ ...item(1, 'a', OutlineKind.Action), seen: seen('') }], locked(1, 'a'))).toEqual([]);
  });
});

describe('formItems, locks the developer sets', () => {
  const outline = [item(1, 'h1', OutlineKind.Heading), item(2, 'p', OutlineKind.Text)];
  const probes = {
    [key(1)]: probe(1, 'h1', { text: 'Plan your launch' }),
    [key(2)]: probe(2, 'p', { editability: Editability.CodeText, hint: 'Set by the developer' })
  };
  const locks = (viewer: Viewer, held: string[] = []) => formItems(outline, probes, { viewer, held: new Set(held) }).map((i) => [i.lock, i.locked]);

  it('every literal field is open by default, also for the client', () => {
    expect(locks(Viewer.Client)[0]).toEqual([Lock.Open, false]);
  });

  it('a field the developer locked stays editable for the developer and closed for the client', () => {
    expect(locks(Viewer.Developer, [key(1)])[0]).toEqual([Lock.Held, false]);
    expect(locks(Viewer.Client, [key(1)])[0]).toEqual([Lock.Held, true]);
  });

  it('a field that comes from code is closed until an agent moves it into content', () => {
    expect(locks(Viewer.Developer)[1]).toEqual([Lock.Code, true]);
  });
});
