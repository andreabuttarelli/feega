import { basename, join } from 'node:path';
import { cleanFileName } from '../../../inspect/src/host/save-file';

export type SaveAsk = { name: string; data: string };

export type SaveDeps = {
  downloads: () => string;
  choose: (suggested: string) => Promise<string | null>;
  write: (file: string, bytes: Buffer) => Promise<void>;
};

export type SaveResult = { ok: true; file: string } | { ok: false; cancelled?: true; reason?: string };

const PNG_NAME = /^[\w.@ -]{1,120}\.png$/;

export function pngAskOf(raw: unknown): { name: string; png: string } | null {
  const ask = raw as Partial<{ name: string; png: string }> | null;
  if (typeof ask?.name !== 'string' || typeof ask.png !== 'string' || ask.png.length === 0) {
    return null;
  }
  const name = basename(ask.name);

  return PNG_NAME.test(name) ? { name, png: ask.png } : null;
}

export function saveAskOf(raw: unknown): SaveAsk | null {
  const ask = raw as Partial<SaveAsk & { png?: string }> | null;
  const data = typeof ask?.data === 'string' && ask.data.length > 0 ? ask.data : ask?.png;
  if (typeof ask?.name !== 'string' || typeof data !== 'string' || data.length === 0) {
    return null;
  }

  return { name: cleanFileName(ask.name), data };
}

export async function savePng(raw: unknown, deps: SaveDeps): Promise<string | null> {
  const ask = pngAskOf(raw);
  if (!ask) {
    return null;
  }
  const file = await deps.choose(join(deps.downloads(), ask.name));
  if (!file) {
    return null;
  }
  await deps.write(file, Buffer.from(ask.png, 'base64'));

  return file;
}

export async function saveFile(raw: unknown, deps: SaveDeps): Promise<SaveResult> {
  const ask = saveAskOf(raw);
  if (!ask) {
    return { ok: false, reason: 'Nothing to save.' };
  }
  try {
    const file = await deps.choose(join(deps.downloads(), ask.name));
    if (!file) {
      return { ok: false, cancelled: true };
    }
    await deps.write(file, Buffer.from(ask.data, 'base64'));

    return { ok: true, file };
  } catch {
    return { ok: false, reason: `Could not save ${ask.name}.` };
  }
}
