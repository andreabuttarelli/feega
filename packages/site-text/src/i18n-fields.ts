import type { Field } from './fields';
import { localesOf, messageFiles, type MessageFile, type ProjectFiles } from './i18n-files';
import { entriesOf, valueOf } from './i18n-json';
import { RULES, Routing, type Route } from './i18n-library';
import { detectLocale, routingOf, switchTo } from './i18n-locale';
import { flat } from './flat';
import { Verdict, type Place, type Source } from './match';
import { segmentsOf } from './segments';
import { rendersAs, hasTokens } from './i18n-template';

export type Sibling = { locale: string; file: string; text: string; route: string };

export type I18n = { locales: { locale: string; route: string }[]; active: string | null; routing: Route; defaultLocale: string | null };

const SITE = 'http://site.local';
const MIN_LOCALES = 2;
const OTHER_LANGUAGE_PARAM = 'lang';

export function treeOfSources(files: Source[]): ProjectFiles {
  const texts = new Map(files.map((file) => [file.path, file.text]));

  return { paths: files.map((file) => file.path), read: (path) => texts.get(path) ?? null };
}

export function localizedLocales(files: Source[]): string[] {
  const locales = localesOf(messageFiles(treeOfSources(files)));

  return locales.length >= MIN_LOCALES ? locales : [];
}

const librariesOf = (tree: ProjectFiles) => {
  const dependencies = tree.read('package.json') ?? '';
  const used = RULES.filter((rule) => rule.packages.some((name) => dependencies.includes(`"${name}"`)));

  return (used.length ? used : RULES).map((rule) => rule.library);
};

export function i18nOf(files: Source[], route: string): I18n | null {
  const tree = treeOfSources(files);
  const locales = localizedLocales(files);
  if (!locales.length) {
    return null;
  }
  const { route: routing, defaultLocale } = routingOf(tree, librariesOf(tree), locales);
  const active = detectLocale({ route }, locales, tree).locale;

  return { locales: locales.map((locale) => ({ locale, route: routeIn(route, locale, { locales, defaultLocale, routing, active }) })), active, routing, defaultLocale };
}

type Context = { locales: string[]; defaultLocale: string | null; routing: Route; active: string | null };

function routeIn(route: string, locale: string, { locales, defaultLocale, routing, active }: Context): string {
  if (locale === active) {
    return route;
  }
  const bare = new URL(`${SITE}${route}`);
  const asDefault = defaultLocale === locale;
  if (routing.routing === Routing.Cookie || routing.routing === Routing.Subdomain) {
    bare.searchParams.delete(OTHER_LANGUAGE_PARAM);
    asDefault || bare.searchParams.set(OTHER_LANGUAGE_PARAM, locale);

    return bare.pathname + bare.search;
  }
  const target = new URL(switchTo({ current: bare.toString(), locale, locales, defaultLocale, route: routing }).url);

  return target.pathname + target.search;
}

export const localeRoutes = (files: Source[], route: string) => i18nOf(files, route)?.locales ?? [];

function keyOfPlace(file: Source, occurrence: number, text: string): string | null {
  const segment = segmentsOf(file.path, file.text).filter((candidate) => candidate.text === text)[occurrence];
  const entry = segment && entriesOf(file.text).find((candidate) => candidate.start === segment.start - 1);

  return entry?.key ?? null;
}

const sameSet = (a: MessageFile, b: MessageFile) => a.library === b.library && a.namespace === b.namespace;

function siblingsOf(tree: ProjectFiles, all: MessageFile[], here: MessageFile, key: string, route: string, context: Context): Sibling[] {
  return all
    .filter((file) => file.locale !== here.locale && sameSet(file, here))
    .flatMap((file) => {
      const text = valueOf(tree.read(file.path) ?? '', key);

      return text === null ? [] : [{ locale: file.locale, file: file.path, text, route: routeIn(route, file.locale, context) }];
    })
    .sort((a, b) => a.locale.localeCompare(b.locale));
}

export function localize(fields: Field[], files: Source[], route: string): Field[] {
  const tree = treeOfSources(files);
  const all = [...new Map(messageFiles(tree).map((file) => [file.path, file])).values()];
  const locales = localesOf(all);
  if (locales.length < MIN_LOCALES) {
    return fields;
  }
  const { route: routing, defaultLocale } = routingOf(tree, librariesOf(tree), locales);
  const { locale } = detectLocale({ route }, locales, tree);
  const context: Context = { locales, defaultLocale, routing, active: locale };
  const sources = new Map(files.map((file) => [file.path, file]));
  const own = (place: Place) => all.find((file) => file.path === place.file);

  return fields.map((field) => {
    if (!locale) {
      return field;
    }
    const kept = field.places.filter((place) => {
      const message = own(place);

      return !message || message.locale === locale;
    });
    const places = field.verdict === Verdict.Locked ? templated(field, all, sources, locale) : kept;
    if (places.length !== 1) {
      return { ...field, places: field.verdict === Verdict.Locked ? field.places : kept, ...(kept.length !== field.places.length && kept.length > 1 && { verdict: Verdict.Shared }) };
    }
    const [place] = places;
    const message = own(place);
    const file = sources.get(place.file);
    const template = field.verdict === Verdict.Locked ? templateOf(place, file!, field.text, all, locale) : undefined;
    const key = message && file ? keyOfPlace(file, place.occurrence, template ?? field.text) : null;
    if (!message || !key) {
      return { ...field, places, verdict: Verdict.Editable, note: '' };
    }

    return { ...field, places, verdict: Verdict.Editable, note: '', key, locale, siblings: siblingsOf(tree, all, message, key, route, context), ...(template !== undefined && { template }) };
  });
}

type Hit = { place: Place; template: string };

function hitsOf(field: Field, all: MessageFile[], sources: Map<string, Source>, locale: string): Hit[] {
  return all
    .filter((file) => file.locale === locale)
    .flatMap((message) => {
      const file = sources.get(message.path);

      return file ? segmentsOf(file.path, file.text).flatMap((segment, index, list) => (hasTokens(segment.text) && rendersAs(segment.text, flat(field.text)) ? [{ place: { file: file.path, occurrence: list.slice(0, index).filter((other) => other.text === segment.text).length }, template: segment.text }] : [])) : [];
    });
}

function templated(field: Field, all: MessageFile[], sources: Map<string, Source>, locale: string): Place[] {
  const hits = hitsOf(field, all, sources, locale);

  return hits.length === 1 ? [hits[0].place] : [];
}

function templateOf(place: Place, file: Source, text: string, all: MessageFile[], locale: string): string | undefined {
  const sources = new Map([[file.path, file]]);

  return hitsOf({ text } as Field, all, sources, locale).find((hit) => hit.place.file === place.file && hit.place.occurrence === place.occurrence)?.template;
}
