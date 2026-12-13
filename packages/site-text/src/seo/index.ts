import type { Source } from '../match';
import { localizedLocales } from '../i18n-fields';
import { unprefixed } from '../routes';
import { Outcome, referenceOf, resolveReference, writeTranslation, type Found } from '../i18n-resolve';
import type { ProjectFiles } from '../i18n-files';
import type { PageContext } from '../i18n-locale';
import { Framework, KEYS, LOCKED_NOTE, Origin, REFUSED, SeoKey, State, type Changes, type Reading, type Readings } from './model';
import { RULES, type Rule } from './rules';
import { lineOf, replaced, traceOf, type Files, type Located, type Place, type Source as Page } from './trace';

export { Framework, Origin, SeoKey } from './model';
export type { Changes } from './model';

export type I18nContext = { context: PageContext; dependencies: string[] };

export type SeoField = { key: SeoKey; value: string; origin: Origin; file: string | null; line: number | null; note: string };

export type Seo = { framework: Framework; file: string; fields: SeoField[] };

export type Written = { ok: true; files: Source[] } | { ok: false; reason: string };

const DEVELOPER_ONLY = new Set([SeoKey.Canonical, SeoKey.Noindex]);

export const developerOnly = (key: SeoKey): boolean => DEVELOPER_ONLY.has(key);

const MANIFEST = 'package.json';

const EMPTY_TITLE = 'The title is empty';

function dependenciesOf(files: Source[]): string[] {
  try {
    const manifest = JSON.parse(files.find((file) => file.path === MANIFEST)?.text ?? '{}');

    return Object.keys({ ...manifest.dependencies, ...manifest.devDependencies });
  } catch {
    return [];
  }
}

type Target = { rule: Rule; page: string };

function targetOf(files: Source[], asked: string): Target | null {
  const route = unprefixed(asked, localizedLocales(files));
  const paths = files.map((file) => file.path);
  const dependencies = dependenciesOf(files);
  const known = files.some((file) => file.path === MANIFEST);
  for (const rule of RULES) {
    const page = rule.dependency === null || !known || dependencies.includes(rule.dependency) ? rule.pageFor(route, paths) : null;
    if (page) {
      return { rule, page };
    }
  }

  return null;
}

export const frameworkAt = (files: Source[], route: string): Framework | null => targetOf(files, route)?.rule.framework ?? null;

const textOf = (files: Source[], path: string) => files.find((file) => file.path === path)?.text ?? '';

const projectOf = (files: Source[]): ProjectFiles => ({ paths: files.map((file) => file.path), read: (path) => files.find((file) => file.path === path)?.text ?? null });

function translationOf(reading: Reading, files: Source[], page: string, i18n: I18nContext | undefined): Found | null {
  if (!i18n || reading.state !== State.Dynamic || !reading.expression) {
    return null;
  }
  const expression = reading.expression.trim();
  const reference = referenceOf(expression.startsWith('{') ? expression : `{${expression}}`, textOf(files, page));
  const found = reference && resolveReference(reference, { files: projectOf(files), context: i18n.context, dependencies: i18n.dependencies });

  return found?.outcome === Outcome.Found ? found : null;
}

type Layer = { file: string; text: string; readings: Readings };

type Analysed = { seo: Seo; target: Target; found: Map<SeoKey, Found>; traced: Map<SeoKey, string> };

const filesOf = (files: Source[], read: (path: string) => string): Files => ({ paths: files.map((file) => file.path), read });

function computedField(key: SeoKey, reading: Reading, source: Page, editable: boolean, files: Source[]): { field: SeoField; located: Located | null } {
  const tag = reading.at === undefined ? null : lineOf(source.text, reading.at);
  const traced = traceOf(reading.expression ?? '', source, tag, filesOf(files, (path) => textOf(files, path)));
  if (editable && traced.located) {
    const { located } = traced;

    return { located, field: { key, value: located.value, origin: Origin.Traced, file: located.file, line: located.line, note: `${reading.expression?.trim()} in ${located.file}` } };
  }

  return { located: null, field: { key, value: '', origin: Origin.Locked, file: traced.place.file, line: traced.place.line, note: LOCKED_NOTE } };
}

function fieldOf(key: SeoKey, readings: Readings, layers: Layer[], target: Target, found: Found | null, files: Source[]): { field: SeoField; located: Located | null } {
  const own = readings[key];
  const page: Page = { path: target.page, text: textOf(files, target.page) };
  if (found) {
    return { located: null, field: { key, value: found.value, origin: Origin.Translated, file: found.file, line: null, note: `Translation ${found.key} in ${found.locale}` } };
  }
  if (own.state === State.Literal) {
    return { located: null, field: { key, value: own.value, origin: Origin.Page, file: target.page, line: null, note: '' } };
  }
  if (own.state === State.Dynamic) {
    return computedField(key, own, page, true, files);
  }
  const above = layers.find((layer) => layer.readings[key].state === State.Literal || (target.rule.stacks && layer.readings[key].state === State.Dynamic));
  if (above && above.readings[key].state === State.Dynamic) {
    return computedField(key, above.readings[key], { path: above.file, text: above.text }, false, files);
  }
  if (above) {
    return { located: null, field: { key, value: above.readings[key].value, origin: Origin.Inherited, file: above.file, line: null, note: `From ${above.file.split('/').pop()}` } };
  }

  return { located: null, field: { key, value: '', origin: Origin.Absent, file: null, line: null, note: '' } };
}

function withSharing(fields: SeoField[], places: Map<SeoKey, Located>): SeoField[] {
  const sameSpot = (one: Located, other: Located) => one.file === other.file && one.start === other.start;

  return fields.map((field) => {
    const own = places.get(field.key);
    const others = own ? [...places].filter(([key, place]) => key !== field.key && sameSpot(place, own)).map(([key]) => key) : [];

    return others.length ? { ...field, note: `${field.note}. Also sets ${others.join(', ')}` } : field;
  });
}

function analyse(files: Source[], route: string, i18n?: I18nContext): Analysed | null {
  const target = targetOf(files, route);
  if (!target) {
    return null;
  }
  const paths = files.map((file) => file.path);
  const readings = target.rule.writerFor(textOf(files, target.page)).read(textOf(files, target.page));
  const layers = target.rule.fallbacks(target.page, paths).map((file) => ({ file, text: textOf(files, file), readings: target.rule.writerFor(textOf(files, file)).read(textOf(files, file)) }));
  const found = new Map<SeoKey, Found>();
  for (const key of KEYS) {
    const one = translationOf(readings[key], files, target.page, i18n);
    one && found.set(key, one);
  }
  const places = new Map<SeoKey, Located>();
  const fields = KEYS.map((key) => {
    const made = fieldOf(key, readings, layers, target, found.get(key) ?? null, files);
    made.located && places.set(key, made.located);

    return made.field;
  });
  const traced = new Map(fields.filter((field) => field.origin === Origin.Traced).map((field) => [field.key, readings[field.key].expression ?? '']));

  return { target, found, traced, seo: { framework: target.rule.framework, file: target.page, fields: withSharing(fields, places) } };
}

export const seoOf = (files: Source[], route: string, i18n?: I18nContext): Seo | null => analyse(files, route, i18n)?.seo ?? null;

const failure = (reason: string): Written => ({ ok: false, reason });

type Traced = { ok: true; path: string; text: string } | { ok: false; reason: string };

function writeTraced(expression: string, value: string, key: SeoKey, page: string, files: Source[], project: ProjectFiles): Traced {
  if (key === SeoKey.Title && !value) {
    return { ok: false, reason: EMPTY_TITLE };
  }
  const traced = traceOf(expression, { path: page, text: project.read(page) ?? '' }, null, filesOf(files, (path) => project.read(path) ?? ''));
  if (!traced.located) {
    return { ok: false, reason: REFUSED.dynamic };
  }

  return { ok: true, path: traced.located.file, text: replaced(project.read(traced.located.file) ?? '', traced.located, value) };
}

export function seoEdits(files: Source[], route: string, changes: Changes, i18n?: I18nContext): Written {
  const analysed = analyse(files, route, i18n);
  if (!analysed) {
    return failure(REFUSED.nowhere);
  }
  const { target, seo, found, traced } = analysed;
  const touched = new Map<string, string>();
  const project: ProjectFiles = { paths: files.map((file) => file.path), read: (path) => touched.get(path) ?? textOf(files, path) };
  const pageChanges: Changes = {};
  for (const key of KEYS.filter((one) => changes[one] !== undefined)) {
    const field = seo.fields.find((one) => one.key === key)!;
    if (field.origin === Origin.Locked) {
      return failure(field.note);
    }
    const expression = traced.get(key);
    if (expression !== undefined) {
      const out = writeTraced(expression, changes[key]!, key, target.page, files, project);
      if (!out.ok) {
        return failure(out.reason);
      }
      touched.set(out.path, out.text);
      continue;
    }
    const translation = found.get(key);
    if (!translation) {
      pageChanges[key] = changes[key];
      continue;
    }
    const out = writeTranslation(translation, changes[key]!, project);
    if (!out.ok) {
      return failure(out.reason);
    }
    touched.set(out.change.path, out.change.after);
  }
  if (Object.keys(pageChanges).length) {
    const text = project.read(target.page) ?? '';
    const out = target.rule.writerFor(text).write(text, pageChanges);
    if (!out.ok) {
      return failure(out.reason);
    }
    touched.set(target.page, out.text);
  }

  return { ok: true, files: [...touched].filter(([path, text]) => text !== textOf(files, path)).map(([path, text]) => ({ path, text })) };
}
