import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { CopyKind, OLD_ARCHIVE, restoreScript } from './bootstrap';
import { copyOut, isDeltaPath, memoryCopies, type Delta } from './copy';
import { gitGithub, type GitHub } from './testing/git-github';
import { realBox, type RealBox } from './testing/real-box';

const T0 = Date.UTC(2026, 11, 23, 18, 0, 0);
const BOARD = '.feega/boards/home/board.json';
const TOKEN = `ghp_${'x'.repeat(36)}`;

const boxes: RealBox[] = [];
const hubs: GitHub[] = [];

afterEach(() => {
  boxes.splice(0).forEach((box) => box.discard());
  hubs.splice(0).forEach((hub) => hub.discard());
});

const BIG = 'filler line\n'.repeat(50_000);

function world() {
  const hub = gitGithub();
  hubs.push(hub);
  const base = hub.push({ 'index.html': 'old\n', 'gone.txt': 'bye\n', 'big.txt': BIG, 'up.txt': 'v1\n' });
  const box = realBox();
  boxes.push(box);
  Object.entries({ 'index.html': 'old\n', 'gone.txt': 'bye\n', 'big.txt': BIG, 'up.txt': 'v1\n' }).forEach(([path, text]) => box.write(path, text));
  box.markBaseline();
  const copies = memoryCopies();
  const out = () => copyOut({ run: box.run, store: copies, orgId: 'org', projectId: 'p1', nowMs: T0, delta: { gh: hub, baseSha: base, repo: 'acme/site' } });

  return { hub, base, box, copies, out };
}

const deltaOf = (bytes: Uint8Array): Delta => JSON.parse(gunzipSync(Buffer.from(bytes)).toString());

describe('a private copy that holds only what changed', () => {
  it('holds the changed and new files and the deletions, not the tracked tree', async () => {
    const { box, copies, out } = world();
    box.write('index.html', 'new\n');
    box.write(BOARD, '{"cards":[1]}\n');
    box.remove('gone.txt');

    const made = await out();

    expect(made.ok).toBe(true);
    const path = (made as { path: string }).path;
    expect(isDeltaPath(path)).toBe(true);
    const delta = deltaOf(copies.held.get(path)!);
    expect(delta.files.map((file) => file.path).sort()).toEqual([BOARD, 'index.html']);
    expect(delta.deleted).toEqual(['gone.txt']);
    expect(copies.held.get(path)!.length).toBeLessThan(2000);
  });

  it('leaves out a file with a secret, as the GitHub save does', async () => {
    const { box, copies, out } = world();
    box.write('notes.md', `token ${TOKEN}\n`);
    box.write(BOARD, 'board\n');

    const made = (await out()) as { path: string };

    expect(deltaOf(copies.held.get(made.path)!).files.map((file) => file.path)).toEqual([BOARD]);
  });

  it('falls back to the whole tree when GitHub cannot be asked for the base', async () => {
    const { hub, box, copies, out } = world();
    hub.fail.baseEntries = true;
    box.write(BOARD, 'board\n');

    const made = (await out()) as { path: string };

    expect(isDeltaPath(made.path)).toBe(false);
    expect(copies.held.has(made.path)).toBe(true);
  });
});

describe('restoring a copy that holds only the changes', () => {
  const rebuilt = (base: string, hub: GitHub, files: Record<string, string> = {}) => {
    const box = realBox();
    boxes.push(box);
    execFileSync('tar', ['-x', '-C', box.app], { input: execFileSync('git', ['archive', base], { cwd: hub.dir }) });
    Object.entries(files).forEach(([path, text]) => box.write(path, text));

    return box;
  };

  const apply = async (box: RealBox, bytes: Uint8Array, old: string | null) => {
    const file = join(box.app, '..', 'copy.json.gz');
    writeFileSync(file, bytes);
    await box.run(restoreScript(`file://${file}`, old, CopyKind.Delta));
  };

  it('brings back the board and the edit, and applies the deletion', async () => {
    const { hub, base, box, copies, out } = world();
    box.write('index.html', 'new\n');
    box.write(BOARD, 'board\n');
    box.remove('gone.txt');
    const made = (await out()) as { path: string };
    const machine = rebuilt(base, hub);

    await apply(machine, copies.held.get(made.path)!, null);

    expect(readFileSync(join(machine.app, 'index.html'), 'utf8')).toBe('new\n');
    expect(readFileSync(join(machine.app, BOARD), 'utf8')).toBe('board\n');
    expect(existsSync(join(machine.app, 'gone.txt'))).toBe(false);
    expect(readFileSync(join(machine.app, 'big.txt'), 'utf8')).toBe(BIG);
  });

  it('keeps what GitHub changed since: no deletion of a changed file, both versions of a clash', async () => {
    const { hub, base, box, copies, out } = world();
    box.write('index.html', 'mine\n');
    box.write('up.txt', 'v2\n');
    box.remove('gone.txt');
    const made = (await out()) as { path: string };
    const machine = rebuilt(base, hub, { 'gone.txt': 'github changed it\n', 'index.html': 'github edit\n' });
    const old = join(machine.app, '..', 'old.tgz');
    writeFileSync(old, execFileSync('git', ['archive', '--format=tar.gz', '--prefix=repo-abc/', base], { cwd: hub.dir, maxBuffer: 100_000_000 }));

    await apply(machine, copies.held.get(made.path)!, `cp ${old} ${OLD_ARCHIVE}`);

    expect(readFileSync(join(machine.app, 'gone.txt'), 'utf8')).toBe('github changed it\n');
    expect(readFileSync(join(machine.app, 'index.html'), 'utf8')).toBe('mine\n');
    expect(readFileSync(join(machine.app, 'index.from-github.html'), 'utf8')).toBe('github edit\n');
    expect(readFileSync(join(machine.app, 'up.txt'), 'utf8')).toBe('v2\n');
  });
});
