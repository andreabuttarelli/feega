import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { LiteralWritten, ReadFile } from '@feega/live-edit/files';
import { liveAtOf, reader } from '@feega/live-edit/live-ask';
import type { ProjectFiles } from '@feega/site-text/i18n-files';
import { messageFiles, localesOf } from '@feega/site-text/i18n-files';
import { RULES, type Route } from '@feega/site-text/i18n-library';
import { detectLocale, routingOf, type PageContext } from '@feega/site-text/i18n-locale';
import { Outcome, Origin, referenceOf, resolveReference, writeTranslation, type Found, type Resolution } from '@feega/site-text/i18n-resolve';
import { hasTokens } from '@feega/site-text/i18n-template';
import { filesIn } from '../wiring';
import { spotAt } from './element-spot';

export type LocaleAsk = PageContext & { origin?: Origin };

export type TranslationInfo = { key: string; locale: string; file: string; value: string; locales: string[]; template: boolean };

export type LocaleInfo = { locales: string[]; active: string | null; route: Route; defaultLocale: string | null };

const ONLY_IN_FIELD = 'This text has placeholders. Edit it in the Translation field of the right bar';

export function projectFiles(root: string): ProjectFiles {
  const read = reader(root);

  return { read, paths: () => filesIn(root) };
}

async function dependenciesOf(root: string): Promise<string[]> {
  try {
    const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));

    return Object.keys({ ...manifest.dependencies, ...manifest.devDependencies });
  } catch {
    return [];
  }
}

export async function resolveAt(root: string, at: string, context: PageContext): Promise<Resolution> {
  const read = reader(root);
  const place = liveAtOf(at);
  const spot = await spotAt(read, at);
  const source = place ? await read(place.file) : null;
  const reference = spot?.inner ? referenceOf(spot.inner, source ?? '') : null;
  if (!reference) {
    return { outcome: Outcome.NotTranslated };
  }

  return resolveReference(reference, { files: projectFiles(root), context, dependencies: await dependenciesOf(root) });
}

export const infoOf = (found: Found): TranslationInfo => ({ key: found.key, locale: found.locale, file: found.file, value: found.value, locales: found.locales, template: hasTokens(found.value) });

export async function translatedText(root: string, read: ReadFile, at: string, value: string, ask: LocaleAsk): Promise<LiteralWritten | null> {
  const found = await resolveAt(root, at, ask);
  if (found.outcome === Outcome.NotTranslated) {
    return null;
  }
  if (found.outcome !== Outcome.Found) {
    return { ok: false, reason: found.hint };
  }
  if (ask.origin !== Origin.Field && hasTokens(found.value)) {
    return { ok: false, reason: ONLY_IN_FIELD };
  }
  const out = await writeTranslation(found, value, { ...projectFiles(root), read });

  return out.ok ? { ok: true, changes: out.change.before === out.change.after ? [] : [out.change] } : out;
}

export async function localeInfo(root: string, context: PageContext): Promise<LocaleInfo | null> {
  const files = projectFiles(root);
  const locales = localesOf(await messageFiles(files));
  if (locales.length < 2) {
    return null;
  }
  const dependencies = await dependenciesOf(root);
  const used = RULES.filter((rule) => rule.packages.some((name) => dependencies.includes(name)));
  const { route, defaultLocale } = await routingOf(files, (used.length ? used : RULES).map((rule) => rule.library), locales);

  return { locales, active: (await detectLocale(context, locales, files)).locale, route, defaultLocale };
}
