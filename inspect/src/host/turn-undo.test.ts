import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { spoilTurns, turnWatch } from './ai/turn-changes';
import { fileEdits } from './file-edits';
import { keepTurnUndo, keepUndo, readUndo, TURN_UNDO_KEPT } from './proposals/undo-store';

function app() {
  const root = mkdtempSync(join(tmpdir(), 'turn-undo-'));
  mkdirSync(join(root, 'src'));
  const write = (path: string, text: string) => writeFileSync(join(root, path), text);
  const read = (path: string) => (existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : null);
  write('src/a.html', 'a0\n');
  write('src/b.html', 'b0\n');
  write('src/mine.html', 'm0\n');
  const edits = fileEdits(root);

  async function turn(work: () => void) {
    const watch = turnWatch(root);
    await watch.begin();
    work();
    const changes = await watch.settle();
    for (const { path, before, after } of changes) {
      await edits.agentRecord(path, before, after, 'Claude Code');
    }

    return watch.takeBack();
  }

  return { root, write, read, edits, turn };
}

describe('undo under an agent turn', () => {
  it('takes back the turn and leaves the earlier manual edit', async () => {
    const { write, read, edits, turn } = app();
    await edits.agentWrite('src/mine.html', 'm1\n', 'You');
    const files = await turn(() => {
      write('src/a.html', 'a1\n');
      write('src/new.html', 'n1\n');
    });

    expect((await edits.turnUndo(files!)).ok).toBe(true);
    expect([read('src/a.html'), read('src/new.html'), read('src/mine.html')]).toEqual(['a0\n', null, 'm1\n']);
  });

  it('brings back a deleted file, and Cmd+Z after it walks back in order', async () => {
    const { root, write, read, edits, turn } = app();
    await edits.agentWrite('src/mine.html', 'm1\n', 'You');
    const files = await turn(() => {
      write('src/a.html', 'a1\n');
      rmSync(join(root, 'src/b.html'));
    });

    await edits.turnUndo(files!);
    expect([read('src/a.html'), read('src/b.html')]).toEqual(['a0\n', 'b0\n']);

    await edits.undo();
    expect([read('src/a.html'), read('src/b.html')]).toEqual(['a1\n', null]);
    await edits.undo();
    await edits.undo();
    await edits.undo();
    expect([read('src/a.html'), read('src/b.html'), read('src/mine.html')]).toEqual(['a0\n', 'b0\n', 'm0\n']);
  });

  it('changes nothing and names the file changed after the turn', async () => {
    const { write, read, edits, turn } = app();
    const files = await turn(() => {
      write('src/a.html', 'a1\n');
      write('src/b.html', 'b1\n');
    });
    write('src/b.html', 'b2\n');

    expect(await edits.turnUndo(files!)).toEqual({ ok: false, reason: 'src/b.html changed since. Nothing was put back.' });
    expect([read('src/a.html'), read('src/b.html')]).toEqual(['a1\n', 'b2\n']);
  });

  it('takes back two turns in a row, latest first', async () => {
    const { write, read, edits, turn } = app();
    const first = await turn(() => write('src/a.html', 'a1\n'));
    const second = await turn(() => write('src/a.html', 'a2\n'));

    expect((await edits.turnUndo(first!)).ok).toBe(false);
    expect((await edits.turnUndo(second!)).ok).toBe(true);
    expect((await edits.turnUndo(first!)).ok).toBe(true);
    expect(read('src/a.html')).toBe('a0\n');
  });

  it('cannot be taken back when another turn or the person wrote meanwhile', async () => {
    const { root, write, turn } = app();
    const other = turnWatch(root);
    await other.begin();
    expect(await turn(() => write('src/a.html', 'a1\n'))).toBeNull();
    await other.settle();
    expect(other.takeBack()).toBeNull();

    expect(await turn(() => (write('src/a.html', 'a2\n'), spoilTurns(root)))).toBeNull();
    expect(await turn(() => write('src/a.html', 'a3\n'))).not.toBeNull();
  });

  it('cannot be taken back when it wrote bytes it cannot keep', async () => {
    const { root, turn } = app();

    expect(await turn(() => writeFileSync(join(root, 'src/logo.png'), Buffer.from([0x89, 0x50, 0, 0xff])))).toBeNull();
  });
});

describe('records kept on disk', () => {
  it('holds only the latest turns, and leaves proposal records', async () => {
    const root = mkdtempSync(join(tmpdir(), 'turn-kept-'));
    const ids = Array.from({ length: TURN_UNDO_KEPT + 2 }, (_, i) => `turn-chat-1-${1000 + i}`);
    await keepUndo(root, 'a-proposal', [], null);
    for (const id of ids) {
      await keepTurnUndo(root, id, []);
    }

    expect(await Promise.all(ids.map(async (id) => (await readUndo(root, id)) !== null))).toEqual(ids.map((_, i) => i >= 2));
    expect(await readUndo(root, 'a-proposal')).not.toBeNull();
  });
});
