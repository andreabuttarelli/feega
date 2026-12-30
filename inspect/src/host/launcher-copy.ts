import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const MODULES = JSON.stringify({ type: 'module' });

async function put(to: string, content: Buffer | string): Promise<void> {
  const staged = `${to}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  await writeFile(staged, content);
  await rename(staged, to);
}

async function copyTree(source: string, target: string): Promise<void> {
  await mkdir(target, { recursive: true });

  for (const entry of await readdir(source, { withFileTypes: true })) {
    const from = join(source, entry.name);
    const to = join(target, entry.name);

    if (entry.isDirectory()) {
      await copyTree(from, to);
      continue;
    }
    await put(to, await readFile(from));
  }
}

export async function copyLauncher(source: string, target: string): Promise<void> {
  await copyTree(source, target);
  await put(join(target, 'package.json'), MODULES);
}
