import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { watchProject, type Batch } from './project-watch';

const DEBOUNCE_MS = 60;
const SETTLE_MS = 600;
const SILENCE_MS = 500;
const ARM_MS = 300;

const closers: (() => void)[] = [];

afterEach(() => closers.splice(0).forEach((close) => close()));

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function watched() {
  const root = mkdtempSync(join(tmpdir(), 'feega-watch-data-'));
  await pause(ARM_MS);
  const batches: Batch[] = [];
  closers.push(watchProject(root, (batch) => batches.push(batch), { debounceMs: DEBOUNCE_MS }).dispose);
  await pause(ARM_MS);

  return { root, batches };
}

const filesOf = (batches: Batch[]) => batches.flatMap((b) => [...b.structure, ...b.content]);

describe('watchProject data files', () => {
  it('reports a view saved under .feega/views', async () => {
    const { root, batches } = await watched();

    mkdirSync(join(root, '.feega/views'), { recursive: true });
    writeFileSync(join(root, '.feega/views/weekly.json'), '{}');
    await pause(SETTLE_MS);

    expect(filesOf(batches)).toContain('.feega/views/weekly.json');
  });

  it('reports the nav file', async () => {
    const { root, batches } = await watched();

    mkdirSync(join(root, '.feega'), { recursive: true });
    writeFileSync(join(root, '.feega/nav.json'), '{}');
    await pause(SETTLE_MS);

    expect(filesOf(batches)).toContain('.feega/nav.json');
  });

  it('reports a markdown entry that appears', async () => {
    const { root, batches } = await watched();

    mkdirSync(join(root, 'notes'));
    writeFileSync(join(root, 'notes/one.md'), '---\ntitle: One\n---\n');
    await pause(SETTLE_MS);

    expect(filesOf(batches)).toContain('notes/one.md');
  });

  it('answers a burst of 200 entries with one message', async () => {
    const { root, batches } = await watched();

    mkdirSync(join(root, 'notes'));
    for (let i = 0; i < 200; i++) {
      writeFileSync(join(root, `notes/${i}.md`), `${i}`);
    }
    await pause(SETTLE_MS);

    expect(batches).toHaveLength(1);
    expect(filesOf(batches)).toHaveLength(200);
  });

  it('stays silent for the caches the editor writes itself', async () => {
    const { root, batches } = await watched();

    mkdirSync(join(root, '.feega/cache'), { recursive: true });
    writeFileSync(join(root, '.feega/cache/view-runs.json'), '{}');
    await pause(SILENCE_MS);

    expect(batches).toEqual([]);
  });
});
