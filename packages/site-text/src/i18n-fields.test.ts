import { describe, expect, it } from 'vitest';
import { applyEdits, Refusal } from './apply';
import { editsOf, fieldsOf } from './fields';
import { localeRoutes, localizedLocales } from './i18n-fields';
import { Verdict } from './match';

const EN = '{\n  "nav": { "pricing": "Pricing", "brand": "Feega" },\n  "hello": "Hello {name}, welcome"\n}\n';
const IT = '{\n  "nav": { "pricing": "Pricing", "brand": "Feega" },\n  "hello": "Ciao {name}, benvenuto"\n}\n';
const FR = '{\n  "nav": { "pricing": "Tarifs", "brand": "Feega" },\n  "hello": "Salut {name}"\n}\n';

const FILES = [
  { path: 'messages/en.json', text: EN },
  { path: 'messages/it.json', text: IT },
  { path: 'messages/fr.json', text: FR },
  { path: 'src/routing.ts', text: "defineRouting({ defaultLocale: 'en', localePrefix: 'as-needed' })" },
  { path: 'package.json', text: '{"dependencies":{"next-intl":"4"}}' }
];

describe('the same text in several locale files', () => {
  it('is shared when no language is known', () => {
    expect(fieldsOf(['Pricing'], FILES.slice(0, 2))[0].verdict).toBe(Verdict.Shared);
  });

  it('is editable in the file of the page language instead of shared', () => {
    const [field] = fieldsOf(['Pricing'], FILES, { route: '/it/pricing' });

    expect(field).toMatchObject({ verdict: Verdict.Editable, locale: 'it', key: 'nav.pricing', places: [{ file: 'messages/it.json', occurrence: 0 }] });
  });

  it('uses the default language for a route without a prefix', () => {
    const [field] = fieldsOf(['Pricing'], FILES, { route: '/pricing' });

    expect(field).toMatchObject({ verdict: Verdict.Editable, locale: 'en', key: 'nav.pricing' });
  });

  it('lists the other languages of the same key, with the page that shows them', () => {
    const [field] = fieldsOf(['Pricing'], FILES, { route: '/it/pricing' });

    expect(field.siblings).toEqual([
      { locale: 'en', file: 'messages/en.json', text: 'Pricing', route: '/pricing' },
      { locale: 'fr', file: 'messages/fr.json', text: 'Tarifs', route: '/fr/pricing' }
    ]);
  });

  it('edits only the active language file by key even when the text repeats', () => {
    const fields = fieldsOf(['Pricing'], FILES, { route: '/it/pricing' });
    const edits = editsOf(fields, { f0: 'Prezzi' });
    const out = applyEdits(FILES, edits);

    expect(edits).toEqual([{ file: 'messages/it.json', before: 'Pricing', after: 'Prezzi', occurrence: 0, key: 'nav.pricing' }]);
    expect(out).toMatchObject({ ok: true, files: [{ path: 'messages/it.json', text: IT.replace('"pricing": "Pricing"', '"pricing": "Prezzi"') }] });
  });

  it('edits another language of the key from the page in that language', () => {
    const fields = fieldsOf(['Tarifs'], FILES, { route: '/fr/pricing' });

    expect(applyEdits(FILES, editsOf(fields, { f0: 'Prix' }))).toMatchObject({ ok: true, files: [{ path: 'messages/fr.json' }] });
  });

  it('refuses a key edit when the value moved in the repo', () => {
    const out = applyEdits(FILES, [{ file: 'messages/it.json', before: 'Old', after: 'New', occurrence: 0, key: 'nav.pricing' }]);

    expect(out).toMatchObject({ ok: false, refusal: Refusal.Moved });
  });
});

describe('texts with placeholders', () => {
  it('matches the rendered text to its template in the page language', () => {
    const [field] = fieldsOf(['Ciao Anna, benvenuto'], FILES, { route: '/it' });

    expect(field).toMatchObject({ verdict: Verdict.Editable, template: 'Ciao {name}, benvenuto', key: 'hello', locale: 'it' });
  });

  it('edits the template keeping the tokens', () => {
    const fields = fieldsOf(['Ciao Anna, benvenuto'], FILES, { route: '/it' });
    const out = applyEdits(FILES, editsOf(fields, { f0: 'Salve {name}, ben arrivato' }));

    expect(out).toMatchObject({ ok: true, files: [{ path: 'messages/it.json', text: IT.replace('Ciao {name}, benvenuto', 'Salve {name}, ben arrivato') }] });
  });

  it('refuses a template that loses a token', () => {
    const fields = fieldsOf(['Ciao Anna, benvenuto'], FILES, { route: '/it' });

    expect(applyEdits(FILES, editsOf(fields, { f0: 'Salve' }))).toMatchObject({ ok: false, refusal: Refusal.Placeholders });
  });
});

describe('the locales of a site', () => {
  it('lists them from the message files and gives the page route in each', () => {
    expect(localizedLocales(FILES)).toEqual(['en', 'fr', 'it']);
    expect(localeRoutes(FILES, '/it/pricing')).toEqual([
      { locale: 'en', route: '/pricing' },
      { locale: 'fr', route: '/fr/pricing' },
      { locale: 'it', route: '/it/pricing' }
    ]);
  });

  it('is empty for a single language', () => {
    expect(localizedLocales([FILES[0], FILES[3]])).toEqual([]);
  });
});
