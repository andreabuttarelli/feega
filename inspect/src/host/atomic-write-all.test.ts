import { chmodSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { WriteFailed, realDisk, writeAll, type Disk } from './atomic-write-all';

const made: string[] = [];

function folder() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'feega-atomic-')));
  made.push(dir);
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/a.css'), 'a-before\n');
  writeFileSync(join(dir, 'src/b.css'), 'b-before\n');
  writeFileSync(join(dir, 'src/c.css'), 'c-before\n');

  return dir;
}

const text = (dir: string, file: string) => readFileSync(join(dir, file), 'utf8');
const leftovers = (dir: string) => readdirSync(join(dir, 'src')).filter((name) => name.endsWith('.feega-tmp'));
const inode = (dir: string, file: string) => statSync(join(dir, file)).ino;

const error = (code: string) => Object.assign(new Error(code), { code });

function failing(on: { op: keyof Disk; nth: number; code: string }): Disk {
  const calls: Partial<Record<keyof Disk, number>> = {};
  const wrapped: Record<string, unknown> = {};
  for (const [name, fn] of Object.entries(realDisk)) {
    wrapped[name] = (...args: unknown[]) => {
      const count = (calls[name as keyof Disk] = (calls[name as keyof Disk] ?? 0) + 1);
      if (name === on.op && count === on.nth) {
        return Promise.reject(error(on.code));
      }

      return (fn as (...a: unknown[]) => Promise<unknown>)(...args);
    };
  }

  return wrapped as Disk;
}

function dyingAfterRenames(allowed: number): Disk {
  let renames = 0;
  const wrapped: Record<string, unknown> = {};
  for (const [name, fn] of Object.entries(realDisk)) {
    wrapped[name] = (...args: unknown[]) => {
      if (renames >= allowed) {
        return Promise.reject(error('EIO'));
      }
      name === 'rename' && renames++;

      return (fn as (...a: unknown[]) => Promise<unknown>)(...args);
    };
  }

  return wrapped as Disk;
}

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('writeAll', () => {
  it('writes, creates and removes files in one go and leaves no temporary file', async () => {
    const dir = folder();

    await writeAll([
      { full: join(dir, 'src/a.css'), text: 'a-after\n' },
      { full: join(dir, 'src/new.css'), text: 'new\n' },
      { full: join(dir, 'src/c.css'), text: null }
    ]);

    expect(text(dir, 'src/a.css')).toBe('a-after\n');
    expect(text(dir, 'src/new.css')).toBe('new\n');
    expect(existsSync(join(dir, 'src/c.css'))).toBe(false);
    expect(leftovers(dir)).toEqual([]);
  });

  it('changes nothing when the disk is full on the second file, and says which file and why', async () => {
    const dir = folder();
    const puts = [
      { full: join(dir, 'src/a.css'), text: 'a-after\n' },
      { full: join(dir, 'src/b.css'), text: 'b-after\n' }
    ];

    const failure = await writeAll(puts, failing({ op: 'writeFile', nth: 2, code: 'ENOSPC' })).catch((caught: WriteFailed) => caught);

    expect(failure).toBeInstanceOf(WriteFailed);
    expect(failure).toMatchObject({ file: join(dir, 'src/b.css'), reason: 'the disk is full' });
    expect(text(dir, 'src/a.css')).toBe('a-before\n');
    expect(text(dir, 'src/b.css')).toBe('b-before\n');
    expect(leftovers(dir)).toEqual([]);
  });

  it('puts the first file back when the second cannot be replaced', async () => {
    const dir = folder();
    const puts = [
      { full: join(dir, 'src/a.css'), text: 'a-after\n' },
      { full: join(dir, 'src/b.css'), text: 'b-after\n' }
    ];

    const failure = await writeAll(puts, failing({ op: 'rename', nth: 2, code: 'EACCES' })).catch((caught: WriteFailed) => caught);

    expect(failure).toMatchObject({ file: join(dir, 'src/b.css'), reason: 'permission denied' });
    expect(text(dir, 'src/a.css')).toBe('a-before\n');
    expect(text(dir, 'src/b.css')).toBe('b-before\n');
    expect(leftovers(dir)).toEqual([]);
  });

  it('una cartella tenuta aperta da un altro processo non fa fallire la scrittura', async () => {
    const dir = folder();

    await writeAll([{ full: join(dir, 'src/a.css'), text: 'a-after\n' }], failing({ op: 'rename', nth: 1, code: 'EPERM' }));

    expect(text(dir, 'src/a.css')).toBe('a-after\n');
    expect(leftovers(dir)).toEqual([]);
  });

  it('refuses a read-only file without touching the others', async () => {
    const dir = folder();
    chmodSync(join(dir, 'src/b.css'), 0o444);
    const puts = [
      { full: join(dir, 'src/a.css'), text: 'a-after\n' },
      { full: join(dir, 'src/b.css'), text: 'b-after\n' }
    ];

    const failure = await writeAll(puts).catch((caught: WriteFailed) => caught);

    expect(failure).toMatchObject({ file: join(dir, 'src/b.css'), reason: 'permission denied' });
    expect(text(dir, 'src/a.css')).toBe('a-before\n');
    expect(text(dir, 'src/b.css')).toBe('b-before\n');
  });

  it('puts back a removed file and removes a created one when a later file fails', async () => {
    const dir = folder();
    const puts = [
      { full: join(dir, 'src/a.css'), text: null },
      { full: join(dir, 'src/new.css'), text: 'new\n' },
      { full: join(dir, 'src/b.css'), text: 'b-after\n' }
    ];

    await expect(writeAll(puts, failing({ op: 'rename', nth: 2, code: 'EACCES' }))).rejects.toBeInstanceOf(WriteFailed);

    expect(text(dir, 'src/a.css')).toBe('a-before\n');
    expect(existsSync(join(dir, 'src/new.css'))).toBe(false);
    expect(text(dir, 'src/b.css')).toBe('b-before\n');
  });

  it('names the files it could not put back', async () => {
    const dir = folder();
    const puts = [
      { full: join(dir, 'src/a.css'), text: 'a-after\n' },
      { full: join(dir, 'src/b.css'), text: 'b-after\n' }
    ];

    const failure = await writeAll(puts, dyingAfterRenames(1)).catch((caught: WriteFailed) => caught);

    expect(failure).toMatchObject({ file: join(dir, 'src/b.css') });
    expect((failure as WriteFailed).reason).toContain(`Could not put back: ${join(dir, 'src/a.css')}`);
  });

  it('never leaves a file cut short when the process dies between two renames', async () => {
    const dir = folder();
    const puts = [
      { full: join(dir, 'src/a.css'), text: 'a-after is much longer than before\n' },
      { full: join(dir, 'src/b.css'), text: 'b-after is much longer than before\n' },
      { full: join(dir, 'src/c.css'), text: 'c-after is much longer than before\n' }
    ];

    await expect(writeAll(puts, dyingAfterRenames(1))).rejects.toBeInstanceOf(WriteFailed);

    for (const [file, before, after] of [['src/a.css', 'a-before\n', puts[0].text], ['src/b.css', 'b-before\n', puts[1].text], ['src/c.css', 'c-before\n', puts[2].text]]) {
      expect([before, after]).toContain(text(dir, file));
    }
  });

  it('writes through a symlink and keeps the link', async () => {
    const dir = folder();
    mkdirSync(join(dir, 'shared'));
    writeFileSync(join(dir, 'shared/real.css'), 'real-before\n');
    symlinkSync(join(dir, 'shared/real.css'), join(dir, 'src/link.css'));

    await writeAll([{ full: join(dir, 'src/link.css'), text: 'real-after\n' }]);

    expect(lstatSync(join(dir, 'src/link.css')).isSymbolicLink()).toBe(true);
    expect(text(dir, 'shared/real.css')).toBe('real-after\n');
    expect(readdirSync(join(dir, 'shared'))).toEqual(['real.css']);
  });

  it('keeps the permissions of an executable file', async () => {
    const dir = folder();
    chmodSync(join(dir, 'src/a.css'), 0o755);

    await writeAll([{ full: join(dir, 'src/a.css'), text: 'a-after\n' }]);

    expect(statSync(join(dir, 'src/a.css')).mode & 0o777).toBe(0o755);
  });

  it('keeps line endings and base64 content byte for byte', async () => {
    const dir = folder();
    const png = Buffer.from([0, 1, 2, 255, 254]);

    await writeAll([
      { full: join(dir, 'src/a.css'), text: 'one\r\ntwo\r\n' },
      { full: join(dir, 'src/image.bin'), text: png.toString('base64'), encoding: 'base64' }
    ]);

    expect(readFileSync(join(dir, 'src/a.css'))).toEqual(Buffer.from('one\r\ntwo\r\n'));
    expect(readFileSync(join(dir, 'src/image.bin'))).toEqual(png);
  });

  it('writes in place in a read-only folder with a writable file, and puts the old content back on failure', async () => {
    const dir = folder();
    mkdirSync(join(dir, 'locked'));
    writeFileSync(join(dir, 'locked/x.css'), 'x-before\n');
    chmodSync(join(dir, 'locked'), 0o555);
    const puts = [
      { full: join(dir, 'locked/x.css'), text: 'x-after\n' },
      { full: join(dir, 'src/a.css'), text: 'a-after\n' }
    ];

    try {
      await writeAll(puts);
      expect(text(dir, 'locked/x.css')).toBe('x-after\n');

      await expect(writeAll([{ full: join(dir, 'locked/x.css'), text: 'x-again\n' }, { full: join(dir, 'src/b.css'), text: 'b-after\n' }], failing({ op: 'rename', nth: 1, code: 'EACCES' }))).rejects.toBeInstanceOf(WriteFailed);
      expect(text(dir, 'locked/x.css')).toBe('x-after\n');
      expect(text(dir, 'src/b.css')).toBe('b-before\n');
    } finally {
      chmodSync(join(dir, 'locked'), 0o755);
    }
  });

  it('keeps every name of a file with more than one link by writing in place', async () => {
    const dir = folder();
    linkSync(join(dir, 'src/a.css'), join(dir, 'src/a-link.css'));
    const before = inode(dir, 'src/a.css');

    await writeAll([{ full: join(dir, 'src/a.css'), text: 'a-after\n' }]);

    expect(text(dir, 'src/a-link.css')).toBe('a-after\n');
    expect(inode(dir, 'src/a.css')).toBe(before);
  });

  it('keeps the file of another owner by writing in place', async () => {
    const dir = folder();
    const before = inode(dir, 'src/a.css');
    const foreign: Disk = { ...realDisk, stat: async (file) => ({ ...(await realDisk.stat(file)), uid: (process.getuid?.() ?? 0) + 1 }) };

    await writeAll([{ full: join(dir, 'src/a.css'), text: 'a-after\n' }], foreign);

    expect(text(dir, 'src/a.css')).toBe('a-after\n');
    expect(inode(dir, 'src/a.css')).toBe(before);
  });

  it('puts the old content back in place when a later file fails', async () => {
    const dir = folder();
    linkSync(join(dir, 'src/a.css'), join(dir, 'src/a-link.css'));
    const puts = [
      { full: join(dir, 'src/a.css'), text: 'a-after\n' },
      { full: join(dir, 'src/b.css'), text: 'b-after\n' }
    ];

    await expect(writeAll(puts, failing({ op: 'rename', nth: 1, code: 'EACCES' }))).rejects.toBeInstanceOf(WriteFailed);

    expect(text(dir, 'src/a.css')).toBe('a-before\n');
    expect(text(dir, 'src/a-link.css')).toBe('a-before\n');
    expect(text(dir, 'src/b.css')).toBe('b-before\n');
  });

  it('names its temporary file as a hidden file so watchers skip it', async () => {
    const dir = folder();
    const seen: string[] = [];
    const spying: Disk = { ...realDisk, writeFile: async (file, bytes) => (seen.push(file), realDisk.writeFile(file, bytes)) };

    await writeAll([{ full: join(dir, 'src/a.css'), text: 'a-after\n' }], spying);

    expect(seen.map((file) => file.split('/').pop())).toEqual([expect.stringMatching(/^\.a\.css\..*\.feega-tmp$/)]);
  });
});
