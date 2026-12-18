import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

let counter = 0;

export async function writeAtomic(file: string, content: string | Buffer): Promise<void> {
  const temp = `${file}.${process.pid}.${++counter}.tmp`;
  await mkdir(dirname(file), { recursive: true });
  try {
    await writeFile(temp, content);
    await rename(temp, file);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}
