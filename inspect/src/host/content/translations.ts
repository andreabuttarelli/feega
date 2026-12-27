import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { LiteralWritten } from '@feega/live-edit/literal-text';
import { PLAIN, unwrapCall, type Wrapper } from '@feega/live-edit/text-wrappers';
import { liveAtOf, reader } from '@feega/live-edit/live-ask';
import type { ProjectFiles } from '@feega/site-text/i18n-files';
import { messageFiles, localesOf } from '@feega/site-text/i18n-files';
import { INLANG_SETTINGS } from '@feega/site-text/i18n-library';
import { RULES, type Route } from '@feega/site-text/i18n-library';
import { configPaths, detectLocale, localeClash, routingOf, type PageContext } from '@feega/site-text/i18n-locale';
import { resolveText, valueAround } from '@feega/site-text/i18n-record';
import { Outcome, Origin, referenceOf, resolveReference, writeTranslation, type Found, type Resolution } from '@feega/site-text/i18n-resolve';
import { hasTokens } from '@feega/site-text/i18n-template';
import { tableOf, writeCell, type CellWrite, type Table } from '@feega/site-text/i18n-table';
import { filesIn } from '../wiring';
import { spotAt } from './element-spot';

export type LocaleAsk = PageContext & { origin?: Origin };

export type OtherLanguage = { locale: string; value: string };

export type TranslationInfo = { key: string; locale: string; file: string; value: string; locales: string[]; template: boolean; row: string; siblings: OtherLanguage[] };

export type LocaleInfo = { locales: string[]; active: string | null; route: Route; defaultLocale: string | null };

const ONLY_IN_FIELD = 'This text has placeholders. Edit it in the Translation field of the right bar';
const COMPUTED_PART = 'Only the translated part can change here. The rest is set by the developer';

export async function projectFiles(root: string): Promise<ProjectFiles> {
  const read = reader(root);
  const paths = await filesIn(root);
  const settings = await read(INLANG_SETTINGS);
  const known = messageFiles({ paths, read: (path) => (path === INLANG_SETTINGS ? settings : null) }).map((file) => file.path);
  const wanted = [...new Set([...configPaths(), ...known])].filter((path) => paths.includes(path));
  const texts = new Map(await Promise.all(wanted.map(async (path) => [path, await read(path)] as const)));

  return { paths, read: (path) => texts.get(path) ?? null };
}

export async function dependenciesOf(root: string): Promise<string[]> {
  try {
    const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));

    return Object.keys({ ...manifest.dependencies, ...manifest.devDependencies });
  } catch {
    return [];
  }
}

type Located = { resolution: Resolution; wrapper: Wrapper };

const SOLE_EXPRESSION = /^\s*(\{\{[^{}]*\}\}|\{[^{}]*\})\s*$/;

function unwrappedMessage(inner: string): { inner: string; wrapper: Wrapper } {
  const sole = inner.match(SOLE_EXPRESSION)?.[1];
  const call = sole ? unwrapCall(sole) : null;

  return call ? { inner: `{${call.argument}}`, wrapper: call.wrapper } : { inner, wrapper: PLAIN };
}

async function locate(root: string, at: string, context: PageContext, rendered: string): Promise<Located> {
  const read = reader(root);
  const place = liveAtOf(at);
  const spot = await spotAt(read, at);
  const source = place ? await read(place.file) : null;
  if (!spot?.inner) {
    return { resolution: { outcome: Outcome.NotTranslated }, wrapper: PLAIN };
  }
  const where = { files: await projectFiles(root), context, dependencies: await dependenciesOf(root) };
  const { inner, wrapper } = unwrappedMessage(spot.inner);
  const reference = referenceOf(inner, source ?? '');
  if (reference) {
    return { resolution: resolveReference(reference, where), wrapper };
  }

  return { resolution: resolveText(spot.inner, source ?? '', rendered, where), wrapper: PLAIN };
}

export const resolveAt = async (root: string, at: string, context: PageContext, rendered = ''): Promise<Resolution> => (await locate(root, at, context, rendered)).resolution;

export async function infoOf(root: string, found: Found): Promise<TranslationInfo> {
  const row = tableOf(await projectFiles(root), null).rows.find((one) => one.cells[found.locale]?.file === found.file && one.cells[found.locale]?.key === found.key);
  const siblings = Object.entries(row?.cells ?? {}).flatMap(([locale, cell]) => (locale !== found.locale && cell.value ? [{ locale, value: cell.value }] : []));

  return { key: found.key, locale: found.locale, file: found.file, value: found.value, locales: found.locales, template: hasTokens(found.value), row: row?.id ?? '', siblings };
}

const languageName = (code: string): string => new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;

const clashReason = ({ route, lang }: { route: string; lang: string }): string => `The address is ${languageName(route)} but the page shown is ${languageName(lang)}. Reload the page and try again.`;

export async function translatedText(root: string, at: string, value: string, ask: LocaleAsk, was?: string): Promise<LiteralWritten | null> {
  const clash = localeClash(ask, localesOf(messageFiles(await projectFiles(root))));
  if (clash) {
    return { ok: false, reason: clashReason(clash) };
  }
  const { resolution: found, wrapper } = await locate(root, at, ask, was ?? '');
  if (found.outcome === Outcome.NotTranslated) {
    return null;
  }
  if (found.outcome !== Outcome.Found) {
    return { ok: false, reason: found.hint };
  }
  if (ask.origin !== Origin.Field && hasTokens(found.value)) {
    return { ok: false, reason: ONLY_IN_FIELD };
  }
  const shown = wrapper.shown(found.value);
  const around = ask.origin === Origin.Field || was === undefined || hasTokens(found.value) ? value : valueAround(was, shown, value);
  if (around === null) {
    return { ok: false, reason: COMPUTED_PART };
  }
  const stored = ask.origin === Origin.Field ? around : wrapper.stored(around, was === undefined ? undefined : shown, found.value);
  const out = writeTranslation(found, stored, await projectFiles(root));

  return out.ok ? { ok: true, changes: out.change.before === out.change.after ? [] : [out.change] } : out;
}

export async function localeInfo(root: string, context: PageContext): Promise<LocaleInfo | null> {
  const files = await projectFiles(root);
  const locales = localesOf(messageFiles(files));
  if (locales.length < 2) {
    return null;
  }
  const dependencies = await dependenciesOf(root);
  const used = RULES.filter((rule) => rule.packages.some((name) => dependencies.includes(name)));
  const { route, defaultLocale } = routingOf(files, (used.length ? used : RULES).map((rule) => rule.library), locales);

  return { locales, active: detectLocale(context, locales, files).locale, route, defaultLocale };
}

export async function translationTable(root: string, context: PageContext): Promise<Table> {
  const info = await localeInfo(root, context);

  return tableOf(await projectFiles(root), info?.defaultLocale ?? null);
}

export async function cellWritten(root: string, ask: CellWrite): Promise<LiteralWritten> {
  const files = await projectFiles(root);
  const out = writeCell(files, tableOf(files, null), ask);

  return out.ok ? { ok: true, changes: out.change.before === out.change.after ? [] : [out.change] } : out;
}
