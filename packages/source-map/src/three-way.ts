import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

const MERGE_TIMEOUT_MS = 10_000;
const MAX_BUFFER = 64 * 1024 * 1024;
const OURS = 'current';
const BASE = 'base';
const THEIRS = 'variant';

export async function mergeThreeWay(current: string, base: string, variant: string): Promise<string | null> {
  if (variant === base || current === variant) {
    return current;
  }
  if (current === base) {
    return variant;
  }

  const dir = await mkdtemp(join(tmpdir(), 'feega-merge-'));
  try {
    await Promise.all([writeFile(join(dir, OURS), current), writeFile(join(dir, BASE), base), writeFile(join(dir, THEIRS), variant)]);
    const { stdout } = await run('git', ['merge-file', '-p', OURS, BASE, THEIRS], { cwd: dir, timeout: MERGE_TIMEOUT_MS, maxBuffer: MAX_BUFFER, encoding: 'utf8' });

    return stdout;
  } catch {
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
