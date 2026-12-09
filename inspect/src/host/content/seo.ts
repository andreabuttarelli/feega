import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { LiteralWritten } from '@feega/live-edit/literal-text';
import type { Source } from '@feega/site-text/match';
import type { PageContext } from '@feega/site-text/i18n-locale';
import { seoEdits, seoOf, type Changes, type Seo } from '@feega/site-text/seo/index';
import { filesIn } from '../wiring';
import { dependenciesOf } from './translations';

export type SeoAsk = { route: string; changes: Changes; context: PageContext };

const READABLE = /\.(?:tsx|jsx|ts|js|mjs|svelte|astro|vue|html|json)$/;
const SKIPPED = /(?:^|\/)(?:package-lock\.json|tsconfig[^/]*\.json)$/;
const MANIFEST = 'package.json';
const MAX_BYTES = 300_000;

export async function sourcesOf(root: string): Promise<Source[]> {
  const paths = (await filesIn(root)).filter((path) => (READABLE.test(path) && !SKIPPED.test(path)) || path === MANIFEST);
  const read = await Promise.all(
    paths.map(async (path) => {
      const size = (await stat(join(root, path)).catch(() => null))?.size ?? Infinity;

      return size <= MAX_BYTES ? { path, text: await readFile(join(root, path), 'utf8') } : null;
    })
  );

  return read.filter((source): source is Source => source !== null);
}

export async function seoRead(root: string, route: string, context: PageContext): Promise<Seo | null> {
  return seoOf(await sourcesOf(root), route, { context: { ...context, route }, dependencies: await dependenciesOf(root) });
}

export async function seoWritten(root: string, ask: SeoAsk): Promise<LiteralWritten> {
  const files = await sourcesOf(root);
  const out = seoEdits(files, ask.route, ask.changes, { context: { ...ask.context, route: ask.route }, dependencies: await dependenciesOf(root) });
  if (!out.ok) {
    return { ok: false, reason: out.reason };
  }

  return { ok: true, changes: out.files.map(({ path, text }) => ({ path, before: files.find((file) => file.path === path)!.text, after: text })) };
}
