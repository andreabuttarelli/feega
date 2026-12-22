import { basename, join } from 'node:path';

export type SaveAsk = { name: string; png: string };

export type SaveDeps = {
  downloads: () => string;
  choose: (suggested: string) => Promise<string | null>;
  write: (file: string, bytes: Buffer) => Promise<void>;
};

const PNG_NAME = /^[\w.@ -]{1,120}\.png$/;

export function saveAskOf(raw: unknown): SaveAsk | null {
  const ask = raw as Partial<SaveAsk> | null;
  if (typeof ask?.name !== 'string' || typeof ask.png !== 'string' || ask.png.length === 0) {
    return null;
  }
  const name = basename(ask.name);

  return PNG_NAME.test(name) ? { name, png: ask.png } : null;
}

export async function savePng(raw: unknown, deps: SaveDeps): Promise<string | null> {
  const ask = saveAskOf(raw);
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
