import { readFile, writeFile } from 'node:fs/promises';
import type { Step } from '../file-edits';

export type Undone = { ok: true } | { ok: false; reason: string };

const CLASH = 'A later change touched the same place, so this one cannot be undone alone. Undo the later one first, or go back to a checkpoint.';

const textOf = (file: Step[number], text: Buffer) => (file.encoding === 'base64' ? text.toString('base64') : text.toString('utf8'));

export async function clashing(step: Step): Promise<boolean> {
  const now = await Promise.all(step.map((file) => readFile(file.full).then((text) => textOf(file, text)).catch(() => null)));

  return now.some((text, at) => text !== step[at].after);
}

export async function undoOne(step: Step): Promise<Undone> {
  if (await clashing(step)) {
    return { ok: false, reason: CLASH };
  }
  for (const file of step) {
    await writeFile(file.full, file.encoding === 'base64' ? Buffer.from(file.before, 'base64') : file.before);
  }

  return { ok: true };
}
