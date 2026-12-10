import { messageFiles, localesOf, type MessageFile, type ProjectFiles } from './i18n-files';
import { Library, NamespaceUse, RULES, type Rule } from './i18n-library';
import { setValue, valueOf } from './i18n-json';
import { detectLocale, type PageContext } from './i18n-locale';
import { hasTokens, sameTokens } from './i18n-template';

export type Reference = { key: string; scopes: Partial<Record<Library, string>>; libraries: Library[] };

const NAMESPACE_SEPARATOR = ':';

function soleOf(inner: string): string | null {
  const text = inner.trim();
  if (text.startsWith('<')) {
    return text;
  }
  const double = text.startsWith('{{') && text.endsWith('}}');
  const single = text.startsWith('{') && text.endsWith('}');
  if (!double && !single) {
    return null;
  }
  const body = (double ? text.slice(2, -2) : text.slice(1, -1)).trim();
  let depth = 0;
  for (const char of body) {
    depth += char === '{' ? 1 : char === '}' ? -1 : 0;
    if (depth < 0) {
      return null;
    }
  }

  return body;
}

type Scope = { name: string; namespace: string | null };

function scopesOf(rule: Rule, source: string): Scope[] {
  return rule.scopes.flatMap((pattern) => [...source.matchAll(new RegExp(pattern.source, pattern.flags))].map((found) => ({ name: found.groups?.var ?? 't', namespace: found.groups?.ns ?? null })));
}

const BARE_CALL = 't';

function scopeOf(rule: Rule, source: string, fn: string | undefined): { accepted: boolean; namespace: string | null } {
  const name = (fn ?? BARE_CALL).split('.')[0];
  const scope = scopesOf(rule, source).find((candidate) => candidate.name === name && candidate.namespace);
  const declared = scopesOf(rule, source).some((candidate) => candidate.name === name);
  const generic = rule.library !== Library.NextIntl || name === BARE_CALL || declared || fn === undefined;

  return { accepted: generic, namespace: scope?.namespace ?? null };
}

export function referenceOf(inner: string, source: string): Reference | null {
  const body = soleOf(inner);
  if (!body) {
    return null;
  }
  let key: string | null = null;
  const scopes: Reference['scopes'] = {};
  const libraries: Library[] = [];
  for (const rule of RULES) {
    for (const pattern of rule.calls) {
      const found = pattern.exec(body);
      if (!found?.groups?.key) {
        continue;
      }
      const scope = scopeOf(rule, source, found.groups.fn);
      if (!scope.accepted) {
        continue;
      }
      key = found.groups.key;
      libraries.push(rule.library);
      if (scope.namespace) {
        scopes[rule.library] = scope.namespace;
      }
    }
  }

  return key ? { key, scopes, libraries } : null;
}

export enum Origin {
  Page = 'page',
  Field = 'field'
}

export enum Outcome {
  NotTranslated = 'not-translated',
  Found = 'found',
  Missing = 'missing',
  Ambiguous = 'ambiguous',
  NoLocale = 'no-locale'
}

export type Found = { outcome: Outcome.Found; key: string; locale: string; file: string; value: string; locales: string[]; editable: boolean; library: Library };
export type Unresolved = { outcome: Outcome.Missing | Outcome.NoLocale; hint: string; key: string; locales: string[] };
export type Ambiguous = { outcome: Outcome.Ambiguous; hint: string; keys: string[]; locales: string[] };
export type Resolution = Found | Unresolved | Ambiguous | { outcome: Outcome.NotTranslated };

type Address = { key: string; namespace: string | null };

function addressOf(reference: Reference, library: Library): Address {
  const rule = ruleOf(library);
  const scope = reference.scopes[library] ?? null;
  if (rule?.namespace === NamespaceUse.Prefix) {
    return { key: scope ? `${scope}.${reference.key}` : reference.key, namespace: null };
  }
  const split = rule?.namespace === NamespaceUse.File ? reference.key.indexOf(NAMESPACE_SEPARATOR) : -1;

  return split < 0 ? { key: reference.key, namespace: scope } : { key: reference.key.slice(split + 1), namespace: reference.key.slice(0, split) };
}

function ruleOf(library: Library) {
  return RULES.find((rule) => rule.library === library);
}

function usable(file: MessageFile, reference: Reference): boolean {
  if (!reference.libraries.includes(file.library)) {
    return false;
  }
  const { namespace } = addressOf(reference, file.library);

  return !namespace || !file.namespace || file.namespace === namespace;
}

function expected(files: MessageFile[], locale: string): string {
  return files.find((file) => file.locale === locale)?.path ?? `messages/${locale}.json`;
}

export type Where = { files: ProjectFiles; context: PageContext; dependencies: string[] };

export function resolveReference(reference: Reference, where: Where): Resolution {
  const all = messageFiles(where.files);
  const candidates = all.filter((file) => usable(file, reference));
  if (!candidates.length) {
    return { outcome: Outcome.NotTranslated };
  }
  const locales = localesOf(candidates);
  const { locale } = detectLocale(where.context, locales, where.files);
  if (!locale) {
    return { outcome: Outcome.NoLocale, key: reference.key, locales, hint: `Cannot tell which language this page shows. Pick a language to edit ${reference.key}` };
  }
  const preferred = [...candidates].sort((a, b) => Number(ruleOf(b.library)?.packages.some((name) => where.dependencies.includes(name))) - Number(ruleOf(a.library)?.packages.some((name) => where.dependencies.includes(name))));
  for (const file of preferred.filter((one) => one.locale === locale)) {
    const text = where.files.read(file.path);
    const { key } = addressOf(reference, file.library);
    const value = text === null ? null : valueOf(text, key);
    if (value !== null) {
      return { outcome: Outcome.Found, key, locale, file: file.path, value, locales, editable: true, library: file.library };
    }
  }

  const here = preferred.find((file) => file.locale === locale) ?? preferred[0];
  const { key } = addressOf(reference, here.library);

  return { outcome: Outcome.Missing, key, locales, hint: `Translation key ${key} not found in ${expected(preferred, locale)}` };
}

export type Change = { path: string; before: string; after: string };

export type Written = { ok: true; change: Change } | { ok: false; reason: string };

const KEEP_TOKENS = 'Keep the {placeholders} as they are';
const EMPTY = 'The text is empty';
const GONE = 'The translation changed in the file. Reload and try again';

export function writeTranslation(found: Found, value: string, files: ProjectFiles): Written {
  if (!value.trim()) {
    return { ok: false, reason: EMPTY };
  }
  if (hasTokens(found.value) || hasTokens(value)) {
    if (!sameTokens(found.value, value)) {
      return { ok: false, reason: KEEP_TOKENS };
    }
  }
  const before = files.read(found.file);
  const after = before === null ? null : setValue(before, found.key, value);

  return before === null || after === null ? { ok: false, reason: GONE } : { ok: true, change: { path: found.file, before, after } };
}
