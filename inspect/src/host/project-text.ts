import { readFile, stat } from 'node:fs/promises';

type Held = { stamp: string; text: string };

const MAX_HELD_BYTES = 96 * 1024 * 1024;

const held = new Map<string, Held>();
let heldBytes = 0;
let diskReads = 0;

const stampOf = (info: { mtimeMs: number; size: number }) => `${info.mtimeMs}:${info.size}`;

function keep(path: string, stamp: string, text: string): void {
  if (heldBytes + text.length > MAX_HELD_BYTES) {
    held.clear();
    heldBytes = 0;
  }
  heldBytes += text.length - (held.get(path)?.text.length ?? 0);
  held.set(path, { stamp, text });
}

export async function textOf(path: string): Promise<string> {
  const info = await stat(path).catch(() => null);
  if (!info) {
    return '';
  }

  const stamp = stampOf(info);
  const hit = held.get(path);
  if (hit?.stamp === stamp) {
    return hit.text;
  }

  diskReads++;
  const text = await readFile(path, 'utf8').catch(() => '');
  keep(path, stamp, text);

  return text;
}

export const textDiskReads = () => diskReads;

export function forgetTexts(): void {
  held.clear();
  heldBytes = 0;
  diskReads = 0;
}
