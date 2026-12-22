import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { Shrink, Shrunk } from './phone-file';

const run = promisify(execFile);
const EDGES = [1600, 1000, 600];
const JPEG_QUALITY = '70';
const SIPS_TIMEOUT_MS = 15_000;
const JPEG_MIME = 'image/jpeg';

async function sipsTo(file: string, edge: number, out: string): Promise<Buffer | null> {
  try {
    await run('sips', ['-Z', String(edge), '-s', 'format', 'jpeg', '-s', 'formatOptions', JPEG_QUALITY, file, '--out', out], { timeout: SIPS_TIMEOUT_MS });

    return await readFile(out);
  } catch {
    return null;
  }
}

export const shrinkPicture: Shrink = async (file, budget) => {
  if (process.platform !== 'darwin') {
    return null;
  }

  const dir = await mkdtemp(join(tmpdir(), 'feega-shrink-'));
  try {
    for (const edge of EDGES) {
      const data = await sipsTo(file, edge, join(dir, `${edge}.jpg`));
      if (data !== null && data.length <= budget) {
        return { mime: JPEG_MIME, data } satisfies Shrunk;
      }
    }

    return null;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};
