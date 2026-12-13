import type { Source } from '../match';
import { localizedLocales } from '../i18n-fields';
import { unprefixed } from '../routes';
import { Outcome, referenceOf, resolveReference, writeTranslation, type Found } from '../i18n-resolve';
import type { ProjectFiles } from '../i18n-files';
import type { PageContext } from '../i18n-locale';
import { Framework, KEYS, LOCKED_NOTE, Origin, REFUSED, SeoKey, State, type Changes, type Reading, type Readings } from './model';
import { RULES, type Rule } from './rules';

export { Framework, Origin, SeoKey } from './model';
export type { Changes } from './model';

export type I18nContext = { context: PageContext; dependencies: string[] };

export type SeoField = { key: SeoKey; value: string; origin: Origin; file: string | null; note: string };

export type Seo = { framework: Framework; file: string; fields: SeoField[] };

export type Written = { ok: true; files: Source[] } | { ok: false; reason: string };

const DEVELOPER_ONLY = new Set([SeoKey.Canonical, SeoKey.Noindex]);

export const developerOnly = (key: SeoKey): boolean => DEVELOPER_ONLY.has(key);

const MANIFEST = 'package.json';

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

type Layer = { file: string; readings: Readings };

type Analysed = { seo: Seo; target: Target; found: Map<SeoKey, Found> };

function fieldOf(key: SeoKey, readings: Readings, layers: Layer[], target: Target, found: Found | null): SeoField {
  const own = readings[key];
  if (found) {
    return { key, value: found.value, origin: Origin.Translated, file: found.file, note: `Translation ${found.key} in ${found.locale}` };
  }
  if (own.state === State.Literal) {
    return { key, value: own.value, origin: Origin.Page, file: target.page, note: '' };
  }
  if (own.state === State.Dynamic) {
    return { key, value: '', origin: Origin.Locked, file: target.page, note: LOCKED_NOTE };
  }
  const above = layers.find((layer) => layer.readings[key].state === State.Literal);

  return above ? { key, value: above.readings[key].value, origin: Origin.Inherited, file: above.file, note: `From ${above.file.split('/').pop()}` } : { key, value: '', origin: Origin.Absent, file: null, note: '' };
}

function analyse(files: Source[], route: string, i18n?: I18nContext): Analysed | null {
  const target = targetOf(files, route);
  if (!target) {
    return null;
  }
  const paths = files.map((file) => file.path);
  const readings = target.rule.writerFor(textOf(files, target.page)).read(textOf(files, target.page));
  const layers = target.rule.fallbacks(target.page, paths).map((file) => ({ file, readings: target.rule.writerFor(textOf(files, file)).read(textOf(files, file)) }));
  const found = new Map<SeoKey, Found>();
  for (const key of KEYS) {
    const one = translationOf(readings[key], files, target.page, i18n);
    one && found.set(key, one);
  }

  return { target, found, seo: { framework: target.rule.framework, file: target.page, fields: KEYS.map((key) => fieldOf(key, readings, layers, target, found.get(key) ?? null)) } };
}

export const seoOf = (files: Source[], route: string, i18n?: I18nContext): Seo | null => analyse(files, route, i18n)?.seo ?? null;

const failure = (reason: string): Written => ({ ok: false, reason });

export function seoEdits(files: Source[], route: string, changes: Changes, i18n?: I18nContext): Written {
  const analysed = analyse(files, route, i18n);
  if (!analysed) {
    return failure(REFUSED.nowhere);
  }
  const { target, seo, found } = analysed;
  const touched = new Map<string, string>();
  const project: ProjectFiles = { paths: files.map((file) => file.path), read: (path) => touched.get(path) ?? textOf(files, path) };
  const pageChanges: Changes = {};
  for (const key of KEYS.filter((one) => changes[one] !== undefined)) {
    const field = seo.fields.find((one) => one.key === key)!;
    if (field.origin === Origin.Locked) {
      return failure(field.note);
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
    const out = target.rule.writerFor(textOf(files, target.page)).write(textOf(files, target.page), pageChanges);
    if (!out.ok) {
      return failure(out.reason);
    }
    touched.set(target.page, out.text);
  }

  return { ok: true, files: [...touched].filter(([path, text]) => text !== textOf(files, path)).map(([path, text]) => ({ path, text })) };
}
