import { describe, expect, it } from 'vitest';
import { entriesOf, setValue, valueOf } from './i18n-json';
import { detectLocale, localeClash, routingOf, switchTo } from './i18n-locale';
import { Library, Routing } from './i18n-library';
import { messageFiles, localesOf, type ProjectFiles } from './i18n-files';
import { Outcome, referenceOf, resolveReference, writeTranslation, type Found } from './i18n-resolve';
import { PieceKind, hasTokens, piecesOf, rendersAs, sameTokens } from './i18n-template';

const filesOf = (tree: Record<string, string>): ProjectFiles => ({ read: (path) => tree[path] ?? null, paths: Object.keys(tree) });

const NESTED_EN = '{\n    "hero": {\n        "lead": "Plan your launch",\n        "cta": "Start"\n    },\n    "greeting": "Hello {name}",\n    "flat.key": "Flat"\n}\n';
const NESTED_IT = '{\n    "hero": {\n        "lead": "Pianifica il lancio",\n        "cta": "Inizia"\n    },\n    "greeting": "Ciao {name}"\n}\n';

type Case = { name: string; library: Library; inner: string; source?: string; tree: Record<string, string>; key: string; file: string; value: string };

const CASES: Case[] = [
  { name: 'next-intl with a namespace', library: Library.NextIntl, inner: "{t('lead')}", source: "const t = useTranslations('hero');", tree: { 'messages/en.json': NESTED_EN, 'messages/it.json': NESTED_IT }, key: 'hero.lead', file: 'messages/it.json', value: 'Pianifica il lancio' },
  { name: 'next-intl getTranslations', library: Library.NextIntl, inner: "{t('cta')}", source: "const t = getTranslations('hero');", tree: { 'messages/en.json': NESTED_EN, 'messages/it.json': NESTED_IT }, key: 'hero.cta', file: 'messages/it.json', value: 'Inizia' },
  { name: 'i18next with a namespace file', library: Library.I18next, inner: '{t("lead")}', source: "const { t } = useTranslation('hero');", tree: { 'public/locales/en/hero.json': '{"lead":"Plan"}', 'public/locales/it/hero.json': '{"lead":"Pianifica"}', 'public/locales/it/common.json': '{"lead":"Wrong"}' }, key: 'lead', file: 'public/locales/it/hero.json', value: 'Pianifica' },
  { name: 'i18next explicit ns:key', library: Library.I18next, inner: "{t('common:save')}", tree: { 'locales/en/common.json': '{"save":"Save"}', 'locales/it/common.json': '{"save":"Salva"}' }, key: 'save', file: 'locales/it/common.json', value: 'Salva' },
  { name: 'i18next Trans', library: Library.I18next, inner: '<Trans i18nKey="hero.lead" />', tree: { 'locales/en.json': NESTED_EN, 'locales/it.json': NESTED_IT }, key: 'hero.lead', file: 'locales/it.json', value: 'Pianifica il lancio' },
  { name: 'react-intl FormattedMessage', library: Library.ReactIntl, inner: '<FormattedMessage id="hero.lead" />', tree: { 'lang/en.json': NESTED_EN, 'lang/it.json': NESTED_IT }, key: 'hero.lead', file: 'lang/it.json', value: 'Pianifica il lancio' },
  { name: 'react-intl formatMessage', library: Library.ReactIntl, inner: "{intl.formatMessage({ id: 'flat.key' })}", tree: { 'lang/en.json': NESTED_EN, 'lang/it.json': '{"flat.key":"Piatto"}' }, key: 'flat.key', file: 'lang/it.json', value: 'Piatto' },
  { name: 'vue-i18n $t in mustaches', library: Library.VueI18n, inner: "{{ $t('hero.lead') }}", tree: { 'src/locales/en.json': NESTED_EN, 'src/locales/it.json': NESTED_IT }, key: 'hero.lead', file: 'src/locales/it.json', value: 'Pianifica il lancio' },
  { name: 'vue-i18n i18n-t', library: Library.VueI18n, inner: '<i18n-t keypath="hero.cta" tag="span" />', tree: { 'locales/en.json': NESTED_EN, 'locales/it.json': NESTED_IT }, key: 'hero.cta', file: 'locales/it.json', value: 'Inizia' },
  { name: 'svelte-i18n $_', library: Library.SvelteI18n, inner: "{$_('hero.lead')}", tree: { 'src/lib/i18n/en.json': NESTED_EN, 'src/lib/i18n/it.json': NESTED_IT }, key: 'hero.lead', file: 'src/lib/i18n/it.json', value: 'Pianifica il lancio' },
  { name: 'Paraglide message function', library: Library.Paraglide, inner: '{m.greeting({ name })}', tree: { 'messages/en.json': NESTED_EN, 'messages/it.json': NESTED_IT }, key: 'greeting', file: 'messages/it.json', value: 'Ciao {name}' },
  { name: 'Paraglide with an inlang path pattern', library: Library.Paraglide, inner: '{m.title()}', tree: { 'project.inlang/settings.json': '{"plugin.inlang.messageFormat":{"pathPattern":"./i18n/strings/{locale}.json"}}', 'i18n/strings/en.json': '{"title":"Hi"}', 'i18n/strings/it.json': '{"title":"Ciao"}' }, key: 'title', file: 'i18n/strings/it.json', value: 'Ciao' }
];

describe('key resolution per library', () => {
  it.each(CASES)('$name', ({ library, inner, source = '', tree, key, file, value }) => {
    const reference = referenceOf(inner, source);
    const out = resolveReference(reference!, { files: filesOf(tree), context: { lang: 'it' }, dependencies: [] });

    expect(reference?.libraries).toContain(library);
    expect(out).toMatchObject({ outcome: Outcome.Found, key, file, value, locale: 'it' });
  });

  it('follows the variable a next-intl namespace was bound to', () => {
    const source = "const hero = getTranslations('Hero');\nconst footer = getTranslations('Footer');";
    const files = filesOf({ 'messages/en.json': '{"Hero":{"title":"A"},"Footer":{"title":"B"}}' });

    expect(resolveReference(referenceOf("{footer('title')}", source)!, { files, context: { lang: 'en' }, dependencies: [] })).toMatchObject({ key: 'Footer.title', value: 'B' });
    expect(referenceOf("{format('title')}", source)).toBeNull();
  });

  it('leaves text that is not a lone translation call to the code', () => {
    expect(referenceOf("{t('a')} and {t('b')}", '')).toBeNull();
    expect(referenceOf('Hello {name}', '')).toBeNull();
    expect(referenceOf('{title}', '')).toBeNull();
  });

  it('says which file is missing the key', () => {
    const out = resolveReference(referenceOf("{t('nope.here')}", '')!, { files: filesOf({ 'messages/en.json': NESTED_EN, 'messages/it.json': NESTED_IT }), context: { lang: 'it' }, dependencies: [] });

    expect(out).toMatchObject({ outcome: Outcome.Missing, hint: 'Translation key nope.here not found in messages/it.json' });
  });

  it('is not a translation when the project has no message files', () => {
    const out = resolveReference(referenceOf("{t('a')}", '')!, { files: filesOf({ 'src/App.tsx': '' }), context: {}, dependencies: [] });

    expect(out.outcome).toBe(Outcome.NotTranslated);
  });

  it('lists the locales from the files', () => {
    expect(localesOf(messageFiles(filesOf({ 'messages/en.json': '{}', 'messages/pt-BR.json': '{}', 'messages/it.json': '{}', 'package.json': '{}' })))).toEqual(['en', 'it', 'pt-BR']);
  });
});

describe('locale detection', () => {
  const files = filesOf({ 'src/i18n/routing.ts': "export const routing = { locales: ['en', 'it'], defaultLocale: 'en' }" });
  const locales = ['en', 'it'];

  it('prefers the url prefix', () => {
    expect(detectLocale({ route: '/it/pricing', lang: 'en' }, locales, files)).toEqual({ locale: 'it', from: 'route' });
  });

  it('reads the query string', () => {
    expect(detectLocale({ route: '/pricing?lng=it' }, locales, files)).toEqual({ locale: 'it', from: 'query' });
  });

  it('reads html lang, matching a regional tag to its language', () => {
    expect(detectLocale({ route: '/', lang: 'it-IT' }, locales, files)).toEqual({ locale: 'it', from: 'lang' });
  });

  it('falls back to the library default locale', () => {
    expect(detectLocale({ route: '/' }, locales, files)).toEqual({ locale: 'en', from: 'config' });
  });

  it('uses the only locale there is', () => {
    expect(detectLocale({}, ['de'], filesOf({}))).toEqual({ locale: 'de', from: 'only' });
  });

  it('gives up when it cannot tell', () => {
    expect((detectLocale({}, locales, filesOf({}))).locale).toBeNull();
  });
});

describe('writing JSON', () => {
  it('changes one value and leaves every other byte alone', () => {
    const after = setValue(NESTED_EN, 'hero.lead', 'Plan "it"')!;

    expect(after).toBe(NESTED_EN.replace('"Plan your launch"', '"Plan \\"it\\""'));
    expect(JSON.parse(after).hero.lead).toBe('Plan "it"');
  });

  it('keeps tab indentation, key order and a missing trailing newline', () => {
    const tabs = '{\n\t"b": "two",\n\t"a": { "x": "one" }\n}';

    expect(setValue(tabs, 'a.x', 'uno')).toBe('{\n\t"b": "two",\n\t"a": { "x": "uno" }\n}');
  });

  it('writes flat keys that contain dots and mixed nesting', () => {
    expect(valueOf(NESTED_EN, 'flat.key')).toBe('Flat');
    expect(setValue(NESTED_EN, 'flat.key', 'Piatto')).toContain('"flat.key": "Piatto"');
    expect(valueOf('{"a.b":{"c":"1"}}', 'a.b.c')).toBe('1');
  });

  it('does not touch a value of another type or a missing key', () => {
    expect(setValue(NESTED_EN, 'hero', 'x')).toBeNull();
    expect(setValue(NESTED_EN, 'missing', 'x')).toBeNull();
  });

  it('lists every string with its dotted key', () => {
    expect(entriesOf(NESTED_EN).map((entry) => entry.key)).toEqual(['hero.lead', 'hero.cta', 'greeting', 'flat.key']);
  });

  it('writes through the resolution to the active locale file', () => {
    const tree = { 'messages/en.json': NESTED_EN, 'messages/it.json': NESTED_IT };
    const files = filesOf(tree);
    const found = (resolveReference(referenceOf("{m.greeting({name})}", '')!, { files, context: { lang: 'it' }, dependencies: [] })) as Found;
    const out = writeTranslation(found, 'Salve {name}', files);

    expect(out).toEqual({ ok: true, change: { path: 'messages/it.json', before: NESTED_IT, after: NESTED_IT.replace('Ciao {name}', 'Salve {name}') } });
  });
});

describe('placeholder templates', () => {
  it('splits single and double brace tokens and nested ICU groups', () => {
    expect(piecesOf('Hi {name}, {{count}} new').map((piece) => [piece.kind, piece.text])).toEqual([
      [PieceKind.Text, 'Hi '],
      [PieceKind.Token, '{name}'],
      [PieceKind.Text, ', '],
      [PieceKind.Token, '{{count}}'],
      [PieceKind.Text, ' new']
    ]);
    expect(piecesOf('{n, plural, one {# item} other {# items}} left').filter((piece) => piece.kind === PieceKind.Token)).toHaveLength(1);
  });

  it('accepts a new text that keeps the tokens, in any order', () => {
    expect(sameTokens('Hello {name}, {n}', '{n} cose, ciao {name}')).toBe(true);
    expect(sameTokens('Hello {name}', 'Ciao')).toBe(false);
  });

  it('refuses a write that drops a token', () => {
    const files = filesOf({ 'messages/it.json': NESTED_IT, 'messages/en.json': NESTED_EN });
    const found = (resolveReference(referenceOf('{m.greeting()}', '')!, { files, context: { lang: 'it' }, dependencies: [] })) as Found;

    expect(writeTranslation(found, 'Ciao', files)).toEqual({ ok: false, reason: 'Keep the {placeholders} as they are' });
  });

  it('recognises rendered text as an instance of a template', () => {
    expect(hasTokens('Hello {name}')).toBe(true);
    expect(rendersAs('Hello {name}', 'Hello Anna')).toBe(true);
    expect(rendersAs('Hello {name}', 'Bye Anna')).toBe(false);
  });
});

describe('switching language', () => {
  const base = { current: 'https://site.test/it/pricing?x=1', locales: ['en', 'it'], defaultLocale: 'en' };

  it.each([
    { name: 'url prefix', route: { routing: Routing.Prefix }, locale: 'en', url: 'https://site.test/en/pricing?x=1' },
    { name: 'url prefix, default language unprefixed', route: { routing: Routing.PrefixAsNeeded }, locale: 'en', url: 'https://site.test/pricing?x=1' },
    { name: 'url prefix as needed, other language', route: { routing: Routing.PrefixAsNeeded }, locale: 'it', url: 'https://site.test/it/pricing?x=1' },
    { name: 'query parameter', route: { routing: Routing.Query, param: 'lng' }, locale: 'en', url: 'https://site.test/it/pricing?x=1&lng=en' },
    { name: 'subdomain', route: { routing: Routing.Subdomain }, locale: 'en', url: 'https://site.test/it/pricing?x=1' }
  ])('$name', ({ route, locale, url }) => {
    expect(switchTo({ ...base, route, locale }).url).toBe(url);
  });

  it('moves from the unprefixed root into a prefix', () => {
    expect(switchTo({ current: 'https://site.test/', locale: 'it', locales: ['en', 'it'], defaultLocale: 'en', route: { routing: Routing.Prefix } }).url).toBe('https://site.test/it');
  });

  it('moves between subdomains', () => {
    expect(switchTo({ current: 'https://it.site.test/a', locale: 'de', locales: ['en', 'it', 'de'], defaultLocale: 'en', route: { routing: Routing.Subdomain } }).url).toBe('https://de.site.test/a');
    expect(switchTo({ current: 'https://it.site.test/a', locale: 'en', locales: ['en', 'it'], defaultLocale: 'en', route: { routing: Routing.Subdomain } }).url).toBe('https://site.test/a');
  });

  it('sets the library cookie and keeps the page', () => {
    expect(switchTo({ ...base, locale: 'en', route: { routing: Routing.Cookie, cookie: 'NEXT_LOCALE' } })).toEqual({ url: base.current, cookie: { name: 'NEXT_LOCALE', value: 'en' } });
  });

  it('finds the address and the page shown in two languages', () => {
    const locales = ['en', 'it'];

    expect(localeClash({ route: '/en/pricing', lang: 'it' }, locales)).toEqual({ route: 'en', lang: 'it' });
    expect(localeClash({ route: '/en/pricing', lang: 'en-US' }, locales)).toBeNull();
    expect(localeClash({ route: '/pricing', lang: 'en' }, locales)).toBeNull();
  });

  it('reads the strategy from the library config', () => {
    const never = filesOf({ 'src/i18n/routing.ts': "defineRouting({ localePrefix: 'never' })" });
    const asNeeded = filesOf({ 'src/i18n/routing.ts': "defineRouting({ defaultLocale: 'en', localePrefix: 'as-needed' })" });
    const dir = filesOf({ 'src/routes/[[lang]]/+page.svelte': '' });

    expect((routingOf(never, [Library.NextIntl], ['en', 'it'])).route).toEqual({ routing: Routing.Cookie, cookie: 'NEXT_LOCALE' });
    expect(routingOf(asNeeded, [Library.NextIntl], ['en', 'it'])).toEqual({ route: { routing: Routing.PrefixAsNeeded }, defaultLocale: 'en' });
    expect((routingOf(dir, [Library.Paraglide], ['en', 'it'])).route.routing).toBe(Routing.PrefixAsNeeded);
    expect((routingOf(filesOf({}), [Library.NextIntl], ['en', 'it'])).route.routing).toBe(Routing.Prefix);
  });
});
