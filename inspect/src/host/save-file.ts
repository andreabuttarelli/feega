import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, isAbsolute, join, relative, sep } from 'node:path';

export type SaveAsk = { name: string; data: string; mimeType?: string };
export type SaveResult = { ok: true; file: string } | { ok: false; cancelled?: true; reason?: string };

const MAX_NAME = 120;
const FALLBACK_NAME = 'download';
const BAD_CHARS = /[\u0000-\u001f\u007f<>:"|?*\\/]/g;
const LEADING_DOTS = /^\.+/;

export function cleanFileName(raw: string): string {
  const base = basename(raw.replace(/\\/g, '/'));
  const cleaned = base.replace(BAD_CHARS, '-').replace(LEADING_DOTS, '').trim().slice(0, MAX_NAME);

  return cleaned === '' || cleaned === '.' || cleaned === '..' ? FALLBACK_NAME : cleaned;
}

export function insideDir(dir: string, raw: string): string {
  const file = join(dir, cleanFileName(raw));
  const rel = relative(dir, file);
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel) || rel.split(sep).length > 1) {
    return join(dir, FALLBACK_NAME);
  }

  return file;
}

function freeName(dir: string, name: string): string {
  const first = insideDir(dir, name);
  if (!existsSync(first)) {
    return first;
  }
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  for (let n = 2; ; n++) {
    const next = insideDir(dir, `${stem}-${n}${extension}`);
    if (!existsSync(next)) {
      return next;
    }
  }
}

export async function saveFileInto(dir: string, rawName: string, data: string): Promise<SaveResult> {
  const name = cleanFileName(rawName);
  try {
    await mkdir(dir, { recursive: true });
    const file = freeName(dir, name);
    await writeFile(file, Buffer.from(data, 'base64'));

    return { ok: true, file };
  } catch {
    return { ok: false, reason: `Could not save ${name}.` };
  }
}

export function saveAskOf(raw: unknown): SaveAsk | null {
  const ask = raw as Partial<SaveAsk> | null;
  if (typeof ask?.name !== 'string' || typeof ask.data !== 'string' || ask.data.length === 0) {
    return null;
  }

  return { name: cleanFileName(ask.name), data: ask.data, ...(typeof ask.mimeType === 'string' && { mimeType: ask.mimeType }) };
}
