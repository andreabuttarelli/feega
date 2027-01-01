import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { chatWatch } from './chat-watch';

const WAIT_MS = 15_000;
const QUIET_MS = 1500;

const dirs: string[] = [];

const quiet = () => new Promise((resolve) => setTimeout(resolve, QUIET_MS));

const fresh = () => {
  const dir = mkdtempSync(join(tmpdir(), 'feega-watch-'));
  dirs.push(dir);

  return dir;
};

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const waitFor = async (check: () => boolean, limit = WAIT_MS) => {
  const until = Date.now() + limit;
  while (Date.now() < until) {
    if (check()) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }

  return check();
};

describe('chatWatch', { timeout: WAIT_MS * 2 }, () => {
  it('sees index.json replaced by a rename', async () => {
    const root = fresh();
    const chats = join(root, '.feega', 'chats');
    const index = join(chats, 'index.json');
    mkdirSync(chats, { recursive: true });
    writeFileSync(index, '{}');
    let changes = 0;
    const watching = chatWatch(() => (changes += 1));
    watching.sync([root]);

    const first = join(chats, 'index.tmp');
    writeFileSync(first, '{"one":1}');
    renameSync(first, index);
    expect(await waitFor(() => changes > 0)).toBe(true);

    const seen = changes;
    const second = join(chats, 'index.tmp');
    writeFileSync(second, '{"two":2}');
    renameSync(second, index);
    expect(await waitFor(() => changes > seen)).toBe(true);
    watching.stop();
  });

  it('ignores other files in the chats folder', async () => {
    const root = fresh();
    const chats = join(root, '.feega', 'chats');
    mkdirSync(chats, { recursive: true });
    writeFileSync(join(chats, 'index.json'), '{}');
    let changes = 0;
    const watching = chatWatch(() => (changes += 1));
    watching.sync([root]);

    await quiet();

    const before = changes;
    writeFileSync(join(chats, 'one.jsonl'), '{}');
    await quiet();
    expect(changes).toBe(before);
    watching.stop();
  });

  it('finds the chats folder when it is created later', async () => {
    const root = fresh();
    let changes = 0;
    const watching = chatWatch(() => (changes += 1));
    watching.sync([root]);

    mkdirSync(join(root, '.feega'));
    mkdirSync(join(root, '.feega', 'chats'));
    writeFileSync(join(root, '.feega', 'chats', 'index.json'), '{}');
    expect(await waitFor(() => changes > 0)).toBe(true);
    watching.stop();
  });
});
