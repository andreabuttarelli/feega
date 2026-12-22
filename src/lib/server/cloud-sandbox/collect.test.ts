import { describe, expect, it } from 'vitest';
import { collectChanges, CHUNK_CHARS, MAX_FILE_BYTES, type BaseEntry } from './collect';

type Box = { path: string; mode: string; sha: string; bytes: Buffer }[];

function boxRun(box: Box) {
  const calls: string[] = [];
  const run = async (script: string): Promise<string> => {
    calls.push(script);

    if (script.includes('ls-files -s')) {
      const range = script.match(/sed -n '(\d+),(\d+)p'/);
      const lines = box.map((file) => `${file.mode} ${file.sha} 0\t${file.path}`);

      return range ? lines.slice(Number(range[1]) - 1, Number(range[2])).join('\n') : lines.join('\n');
    }
    if (script.includes('--batch-check')) {
      return box.map((file) => `${file.sha} ${file.bytes.length}`).join('\n');
    }

    const blob = script.match(/cat-file blob (\w+)/);
    const cut = script.match(/cut -c(\d+)-(\d+)/);
    const file = box.find((entry) => entry.sha === blob?.[1]);

    return file ? file.bytes.toString('base64').slice(Number(cut![1]) - 1, Number(cut![2])) : '';
  };

  return { run, calls };
}

const file = (path: string, text: string | Buffer, sha: string, mode = '100644') => ({ path, mode, sha, bytes: Buffer.from(text) });
const base = (path: string, sha: string, mode = '100644'): BaseEntry => ({ path, sha, mode });

describe('collecting what changed in the box', () => {
  it('returns edits and additions, skips what matches, and deletes what is gone', async () => {
    const box = [file('same.txt', 'a', 'a1'), file('edit.txt', 'new', 'a2'), file('add.txt', 'x', 'a3')];
    const { run } = boxRun(box);
    const { changes, tooBig } = await collectChanges(run, [base('same.txt', 'a1'), base('edit.txt', 'b0'), base('gone.txt', 'a9')]);

    expect(tooBig).toEqual([]);
    expect(changes).toEqual(
      expect.arrayContaining([
        { path: 'edit.txt', mode: '100644', base64: Buffer.from('new').toString('base64') },
        { path: 'add.txt', mode: '100644', base64: Buffer.from('x').toString('base64') },
        { path: 'gone.txt', deleted: true }
      ])
    );
    expect(changes).toHaveLength(3);
  });

  it('sees a changed executable bit as a change', async () => {
    const { run } = boxRun([file('run.sh', 'sh', 'a1', '100755')]);
    const { changes } = await collectChanges(run, [base('run.sh', 'a1', '100644')]);

    expect(changes).toEqual([{ path: 'run.sh', mode: '100755', base64: Buffer.from('sh').toString('base64') }]);
  });

  it('keeps binary bytes and joins a file read in several chunks', async () => {
    const bytes = Buffer.alloc(CHUNK_CHARS, 7);
    const { run, calls } = boxRun([file('big.bin', bytes, 'a1')]);
    const { changes } = await collectChanges(run, []);

    expect(changes).toEqual([{ path: 'big.bin', mode: '100644', base64: bytes.toString('base64') }]);
    expect(calls.filter((call) => call.includes('cat-file blob'))).toHaveLength(2);
  });

  it('lists the files that are too big and reads none of them', async () => {
    const huge = { path: 'video.mp4', mode: '100644', sha: 'a1', bytes: Buffer.alloc(8) };
    const { run, calls } = boxRun([huge]);
    const sized = async (script: string) => (script.includes('--batch-check') ? `a1 ${MAX_FILE_BYTES + 1}` : run(script));
    const { changes, tooBig } = await collectChanges(sized, []);

    expect(tooBig).toEqual([{ path: 'video.mp4', bytes: MAX_FILE_BYTES + 1 }]);
    expect(changes).toEqual([]);
    expect(calls.some((call) => call.includes('cat-file blob'))).toBe(false);
  });

  it('skips submodules', async () => {
    const { run } = boxRun([file('vendor', '', 'a1', '160000')]);

    expect((await collectChanges(run, [])).changes).toEqual([]);
  });

  it('excludes generated folders from what it stages', async () => {
    const { run, calls } = boxRun([]);
    await collectChanges(run, []);

    expect(calls[0]).toContain(":(exclude)node_modules");
    expect(calls[0]).toContain('git add -A');
  });
});
