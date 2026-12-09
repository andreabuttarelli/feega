import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { LiteralWritten } from '@feega/live-edit/literal-text';
import { applyEdits, REFUSAL_COPY, type Edit } from '@feega/site-text/apply';
import { formMessagesOf, type FormMessage } from '@feega/site-text/form-messages';
import { isTextBearing, MAX_FILE_BYTES, MAX_FILES } from '@feega/site-text/kinds';
import type { Source } from '@feega/site-text/match';
import { filesIn } from '../wiring';

async function sourcesOf(root: string): Promise<Source[]> {
  const paths = (await filesIn(root)).filter(isTextBearing).slice(0, MAX_FILES);
  const read = await Promise.all(paths.map(async (path) => ({ path, text: await readFile(join(root, path), 'utf8').catch(() => '') })));

  return read.filter((source) => source.text !== '' && source.text.length <= MAX_FILE_BYTES);
}

export async function formMessagesIn(root: string): Promise<FormMessage[]> {
  return formMessagesOf(await sourcesOf(root));
}

export async function formMessageWritten(root: string, edits: Edit[]): Promise<LiteralWritten> {
  const sources = await sourcesOf(root);
  const applied = applyEdits(sources, edits);
  if (!applied.ok) {
    return { ok: false, reason: REFUSAL_COPY[applied.refusal] };
  }

  return { ok: true, changes: applied.files.map(({ path, text }) => ({ path, before: sources.find((source) => source.path === path)!.text, after: text })) };
}
