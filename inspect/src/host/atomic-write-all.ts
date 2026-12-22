import { access, chmod, constants, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

export type Put = { full: string; text: string | null; encoding?: 'base64' };

export type Disk = {
  readFile: (file: string) => Promise<Buffer>;
  writeFile: (file: string, bytes: Buffer) => Promise<void>;
  rename: (from: string, to: string) => Promise<void>;
  rm: (file: string) => Promise<void>;
  stat: (file: string) => Promise<{ mode: number; nlink: number; uid: number }>;
  writableFolder: (folder: string) => Promise<void>;
  chmod: (file: string, mode: number) => Promise<void>;
  writable: (file: string) => Promise<void>;
  realpath: (file: string) => Promise<string>;
};

export const realDisk: Disk = {
  readFile: (file) => readFile(file),
  writeFile: (file, bytes) => writeFile(file, bytes),
  rename,
  rm: (file) => rm(file, { force: true }),
  stat,
  chmod,
  writable: (file) => access(file, constants.W_OK),
  writableFolder: (folder) => access(folder, constants.W_OK),
  realpath
};

export class WriteFailed extends Error {
  constructor(
    readonly file: string,
    readonly reason: string
  ) {
    super(`${file}: ${reason}`);
  }
}

const MODE_BITS = 0o7777;
const EMPTY = Buffer.alloc(0);
export const TEMP_SUFFIX = 'feega-tmp';

const REASONS: Record<string, string> = {
  ENOSPC: 'the disk is full',
  EACCES: 'permission denied',
  EPERM: 'permission denied',
  EROFS: 'the folder is read-only',
  EDQUOT: 'the disk quota is used up'
};

const codeOf = (error: unknown): string | undefined => (error as NodeJS.ErrnoException).code;

const reasonOf = (error: unknown): string => REASONS[codeOf(error) ?? ''] ?? (error as Error).message;

type Target = { put: Put; real: string; before: Buffer | null; mode: number | undefined; temp: string | null; inPlace: boolean };

let counter = 0;

const tempBeside = (real: string) => join(dirname(real), `.${basename(real)}.${process.pid}.${++counter}.${TEMP_SUFFIX}`);

const bytesOf = ({ text, encoding }: Put) => Buffer.from(text ?? '', encoding);

const DEFAULT_FILE_MODE = 0o666;

const missing = (cause: unknown) => codeOf(cause) === 'ENOENT';

const ownedByOther = (uid: number) => process.getuid !== undefined && uid !== process.getuid();

async function inspected(put: Put, disk: Disk, needBefore: boolean): Promise<Target> {
  const real = await disk.realpath(put.full).catch(() => put.full);
  const found = await disk.stat(real).catch((cause: unknown) => (missing(cause) ? null : Promise.reject(new WriteFailed(put.full, reasonOf(cause)))));
  if (found === null) {
    return { put, real, before: null, mode: undefined, temp: null, inPlace: false };
  }

  await disk.writable(real).catch((cause: unknown) => Promise.reject(new WriteFailed(put.full, reasonOf(cause))));
  const folderLocked = await disk.writableFolder(dirname(real)).then(() => false, () => true);
  const inPlace = folderLocked || found.nlink > 1 || ownedByOther(found.uid);
  const before = needBefore || inPlace ? await disk.readFile(real).catch((cause: unknown) => Promise.reject(new WriteFailed(put.full, reasonOf(cause)))) : EMPTY;

  return { put, real, before, mode: found.mode & MODE_BITS, temp: null, inPlace };
}

async function staged(target: Target, bytes: Buffer, disk: Disk): Promise<string> {
  const temp = tempBeside(target.real);
  target.temp = temp;
  await disk.writeFile(temp, bytes);
  target.mode === undefined || target.mode === (DEFAULT_FILE_MODE & ~process.umask()) || (await disk.chmod(temp, target.mode));

  return temp;
}

async function restored(target: Target, disk: Disk) {
  if (target.before === null) {
    await disk.rm(target.real);
    return;
  }

  if (target.inPlace) {
    await disk.writeFile(target.real, target.before);
    return;
  }

  const temp = await staged(target, target.before, disk);
  await disk.rename(temp, target.real);
  target.temp = null;
}

async function rolledBack(done: Target[], disk: Disk): Promise<string[]> {
  const lost: string[] = [];
  for (const target of done.reverse()) {
    await restored(target, disk).catch(() => lost.push(target.put.full));
  }

  return lost;
}

const cleared = (targets: Target[], disk: Disk) => Promise.all(targets.flatMap((target) => (target.temp ? [disk.rm(target.temp).catch(() => undefined)] : [])));

const removal = (put: Put) => put.text === null;

const BUSY_CODES = new Set(['EPERM', 'EBUSY']);
const BUSY_RETRIES = 8;
const BUSY_WAIT_MS = 25;

async function renamed(temp: string, real: string, disk: Disk) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await disk.rename(temp, real);
    } catch (cause) {
      if (attempt >= BUSY_RETRIES || !BUSY_CODES.has(codeOf(cause) ?? '')) {
        throw cause;
      }
      await new Promise((resume) => setTimeout(resume, BUSY_WAIT_MS * attempt));
    }
  }
}

async function committed(target: Target, disk: Disk) {
  if (removal(target.put)) {
    await disk.rm(target.real);
    return;
  }

  target.inPlace ? await disk.writeFile(target.real, bytesOf(target.put)) : await renamed(target.temp!, target.real, disk);
}

export async function writeAll(puts: Put[], disk: Disk = realDisk): Promise<void> {
  const targets: Target[] = [];
  const done: Target[] = [];
  let current: Target | undefined;
  try {
    for (const put of puts) {
      targets.push(await inspected(put, disk, puts.length > 1));
    }

    for (const target of targets.filter((each) => !removal(each.put) && !each.inPlace)) {
      current = target;
      await staged(target, bytesOf(target.put), disk);
    }

    for (const target of targets) {
      current = target;
      await committed(target, disk);
      target.temp = null;
      done.push(target);
    }
  } catch (error) {
    await cleared(targets, disk);
    const lost = await rolledBack(done, disk);
    await cleared(targets, disk);
    const file = error instanceof WriteFailed ? error.file : (current?.put.full ?? puts[0]?.full ?? '');
    const reason = error instanceof WriteFailed ? error.reason : reasonOf(error);

    throw new WriteFailed(file, lost.length ? `${reason}. Could not put back: ${lost.join(', ')}` : reason);
  }
}
