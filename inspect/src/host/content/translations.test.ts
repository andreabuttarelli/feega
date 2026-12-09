import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { Origin } from '@feega/site-text/i18n-resolve';
import { fileEdits } from '../file-edits';
import { agencyContent } from './agency-content';
import { Editability } from './editability';
import { localeInfo, translationTable } from './translations';

const FIXTURES = fileURLToPath(new URL('../../../test/fixtures/', import.meta.url));

const copied = (name: string) => {
  const root = mkdtempSync(join(tmpdir(), 'i18n-'));
  cpSync(join(FIXTURES, name), root, { recursive: true, filter: (path) => !/(^|\/)(node_modules|\.next|\.svelte-kit)(\/|$)/.test(path) && !path.endsWith('src/lib/paraglide') });

  return root;
};

const at = (root: string, file: string, needle: string) => {
  const lines = readFileSync(join(root, file), 'utf8').split('\n');
  const index = lines.findIndex((line) => line.includes(needle));

  return `${file}:${index + 1}:${lines[index].indexOf('<') + 1}`;
};

const NEXT_PAGE = 'app/[locale]/page.tsx';
const SVELTE_PAGE = 'src/routes/+page.svelte';

const probeOf = (root: string) => agencyContent({ root, edits: { structure: async () => ({ ok: false, reason: '' }), attribute: async () => ({ ok: false, reason: '' }) } });

describe('editing a translated text in the editor host', () => {
  it('makes a next-intl text editable and shows the file it edits', async () => {
    const root = copied('next-intl-app');
    const probe = await probeOf(root).probe(at(root, NEXT_PAGE, '<h1>'), 1, { lang: 'it', route: '/it' });

    expect(probe).toMatchObject({ editability: Editability.Text, text: 'Pianifica il lancio', translation: { key: 'Hero.title', locale: 'it', file: 'messages/it.json', locales: ['en', 'it'] } });
  });

  it('lists the same key in the other languages and the row to write them with', async () => {
    const root = copied('next-intl-app');
    const probe = await probeOf(root).probe(at(root, NEXT_PAGE, '<h1>'), 1, { lang: 'it', route: '/it' });

    expect(probe.translation).toMatchObject({ row: '|Hero.title', siblings: [{ locale: 'en', value: 'Plan your launch' }] });
  });

  it('writes the edit into the message file of the page language and nothing else', async () => {
    const root = copied('next-intl-app');
    const before = readFileSync(join(root, 'messages/it.json'), 'utf8');
    const out = await fileEdits(root).edit({ at: at(root, NEXT_PAGE, '<h1>'), prop: LiveProp.Text, value: 'Pianifica il tuo lancio', was: 'Pianifica il lancio', locale: { lang: 'it', route: '/it' } });

    expect(out.ok).toBe(true);
    expect(readFileSync(join(root, 'messages/it.json'), 'utf8')).toBe(before.replace('Pianifica il lancio', 'Pianifica il tuo lancio'));
    expect(readFileSync(join(root, NEXT_PAGE), 'utf8')).toContain("hero('title')");
  });

  it('writes to the english file when the page is english', async () => {
    const root = copied('next-intl-app');
    await fileEdits(root).edit({ at: at(root, NEXT_PAGE, '<h1>'), prop: LiveProp.Text, value: 'Plan it', locale: { lang: 'en', route: '/en' } });

    expect(readFileSync(join(root, 'messages/en.json'), 'utf8')).toContain('"title": "Plan it"');
    expect(readFileSync(join(root, 'messages/it.json'), 'utf8')).toContain('Pianifica il lancio');
  });

  it('keeps a text with placeholders out of inline editing but editable from the field', async () => {
    const root = copied('next-intl-app');
    const where = at(root, NEXT_PAGE, "footer('greeting'");
    const probe = await probeOf(root).probe(where, 1, { lang: 'it' });
    const inline = await fileEdits(root).edit({ at: where, prop: LiveProp.Text, value: 'Ciao Anna', locale: { lang: 'it' } });
    const refused = await fileEdits(root).edit({ at: where, prop: LiveProp.Text, value: 'Ciao', locale: { lang: 'it', origin: Origin.Field } });
    const field = await fileEdits(root).edit({ at: where, prop: LiveProp.Text, value: 'Salve {name}, ben tornato', locale: { lang: 'it', origin: Origin.Field } });

    expect(probe).toMatchObject({ editability: Editability.CodeText, translation: { template: true, value: 'Ciao {name}, bentornato' } });
    expect(inline.ok).toBe(false);
    expect(refused.ok).toBe(false);
    expect(field.ok).toBe(true);
    expect(readFileSync(join(root, 'messages/it.json'), 'utf8')).toContain('Salve {name}, ben tornato');
  });

  it('keeps the text locked with a clear hint when the key is missing from the file', async () => {
    const root = copied('next-intl-app');
    writeFileSync(join(root, 'messages/it.json'), '{"Hero":{"lead":"x"}}');
    const probe = await probeOf(root).probe(at(root, NEXT_PAGE, '<h1>'), 1, { lang: 'it' });

    expect(probe).toMatchObject({ editability: Editability.CodeText, hint: 'Translation key Hero.title not found in messages/it.json' });
  });

  it('resolves Paraglide functions in a Svelte page', async () => {
    const root = copied('sveltekit-paraglide');
    const probe = await probeOf(root).probe(at(root, SVELTE_PAGE, '<h1>'), 1, { lang: 'it' });

    expect(probe).toMatchObject({ editability: Editability.Text, text: 'Progetta nel tuo codice', translation: { key: 'hero_title', file: 'messages/it.json' } });
  });

  it('offers the translated part of an element that also shows a computed number', async () => {
    const root = copied('sveltekit-paraglide-records');
    const probe = await probeOf(root).probe(at(root, SVELTE_PAGE, '<h1>'), 1, { lang: 'it' }, '58 servizi per persone trans in Italia');

    expect(probe).toMatchObject({ editability: Editability.Text, text: 'servizi per persone trans in Italia', translation: { key: 'services_title_it', file: 'messages/it.json' } });
  });

  it('offers the key a record of message functions holds for the rendered label', async () => {
    const root = copied('sveltekit-paraglide-records');
    const probe = await probeOf(root).probe(at(root, SVELTE_PAGE, '<button>'), 1, { lang: 'en' }, 'Legal support');

    expect(probe).toMatchObject({ editability: Editability.Text, translation: { key: 'services_type_legal', file: 'messages/en.json' } });
  });

  it('writes the edited heading into the message and leaves the number alone', async () => {
    const root = copied('sveltekit-paraglide-records');
    const page = readFileSync(join(root, SVELTE_PAGE), 'utf8');
    const out = await fileEdits(root).edit({ at: at(root, SVELTE_PAGE, '<h1>'), prop: LiveProp.Text, value: '58 servizi per persone trans italiane', was: '58 servizi per persone trans in Italia', locale: { lang: 'it' } });

    expect(out.ok).toBe(true);
    expect(readFileSync(join(root, 'messages/it.json'), 'utf8')).toContain('"services_title_it": "servizi per persone trans italiane"');
    expect(readFileSync(join(root, SVELTE_PAGE), 'utf8')).toBe(page);
  });

  it('writes the translation field text as the whole message', async () => {
    const root = copied('sveltekit-paraglide-records');
    const out = await fileEdits(root).edit({ at: at(root, SVELTE_PAGE, '<h1>'), prop: LiveProp.Text, value: 'servizi per persone trans italiane', was: '58 servizi per persone trans in Italia', locale: { lang: 'it', origin: Origin.Field } });

    expect(out.ok).toBe(true);
    expect(readFileSync(join(root, 'messages/it.json'), 'utf8')).toContain('"services_title_it": "servizi per persone trans italiane"');
  });

  it('refuses a change to the computed number', async () => {
    const root = copied('sveltekit-paraglide-records');
    const out = await fileEdits(root).edit({ at: at(root, SVELTE_PAGE, '<h1>'), prop: LiveProp.Text, value: '60 servizi per persone trans in Italia', was: '58 servizi per persone trans in Italia', locale: { lang: 'it' } });

    expect(out).toMatchObject({ ok: false });
  });

  it('lists the locales and how the site routes between them', async () => {
    expect(await localeInfo(copied('next-intl-app'), { route: '/it' })).toMatchObject({ locales: ['en', 'it'], active: 'it', defaultLocale: 'en', route: { routing: 'prefix' } });
    expect(await localeInfo(copied('sveltekit-paraglide'), { lang: 'en' })).toMatchObject({ locales: ['en', 'it'], active: 'en', route: { routing: 'cookie', cookie: 'PARAGLIDE_LOCALE' } });
  });

  it('hides the switcher for a single language', async () => {
    expect(await localeInfo(copied('sveltekit-css'), {})).toBeNull();
  });
});

describe('the translations table in the editor host', () => {
  it('lists the next-intl keys with every language and the file of each cell', async () => {
    const root = copied('next-intl-app');
    const table = await translationTable(root, { lang: 'it', route: '/it' });

    expect(table.locales).toEqual(['en', 'it']);
    expect(table.rows.find((row) => row.key === 'Hero.title')?.cells).toMatchObject({ en: { file: 'messages/en.json', value: 'Plan your launch' }, it: { file: 'messages/it.json', value: 'Pianifica il lancio' } });
  });

  it('lists the paraglide keys without the schema line', async () => {
    const table = await translationTable(copied('sveltekit-paraglide'), { lang: 'en', route: '/' });

    expect(table.rows.map((row) => row.key)).toEqual(['hero_title', 'hero_lead', 'cta_start', 'welcome_back', 'nav_pricing']);
  });

  it('writes a cell into the file of its language and into nothing else', async () => {
    const root = copied('next-intl-app');
    const english = readFileSync(join(root, 'messages/en.json'), 'utf8');
    const row = (await translationTable(root, {})).rows.find((one) => one.key === 'Hero.cta')!.id;
    const out = await fileEdits(root).cell({ row, locale: 'it', value: 'Comincia gratis' });

    expect(out.ok).toBe(true);
    expect(readFileSync(join(root, 'messages/it.json'), 'utf8')).toContain('"cta": "Comincia gratis"');
    expect(readFileSync(join(root, 'messages/en.json'), 'utf8')).toBe(english);
  });

  it('adds the key a language lacks and lets undo take it away again', async () => {
    const root = copied('next-intl-app');
    const italian = readFileSync(join(root, 'messages/it.json'), 'utf8');
    writeFileSync(join(root, 'messages/it.json'), italian.replace(/,\n\s*"cta": "[^"]*"/, ''));
    const trimmed = readFileSync(join(root, 'messages/it.json'), 'utf8');
    const edits = fileEdits(root);
    const row = (await translationTable(root, {})).rows.find((one) => one.key === 'Hero.cta')!;

    expect(row.cells.it.value).toBeNull();
    expect((await edits.cell({ row: row.id, locale: 'it', value: 'Inizia gratis' })).ok).toBe(true);
    expect(readFileSync(join(root, 'messages/it.json'), 'utf8')).toContain('"cta": "Inizia gratis"');
    await edits.undo();
    expect(readFileSync(join(root, 'messages/it.json'), 'utf8')).toBe(trimmed);
  });

  it('refuses a cell that drops a placeholder', async () => {
    const root = copied('next-intl-app');
    const row = (await translationTable(root, {})).rows.find((one) => one.key === 'Footer.greeting')!.id;

    expect(await fileEdits(root).cell({ row, locale: 'it', value: 'Ciao' })).toMatchObject({ ok: false });
  });
});
