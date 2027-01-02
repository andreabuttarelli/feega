import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileProbes } from './helper-models';

const configs = [{ id: 'model', name: 'Model', category: 'model' as never, current: 'a', values: [{ id: 'a', name: 'A', description: '' }] }];

describe('the helper models file', () => {
  it('keeps the answers of two hosts writing at the same time', () => {
    const home = mkdtempSync(join(tmpdir(), 'feega-models-'));
    const one = fileProbes(home);
    const two = fileProbes(home);
    one.load();
    two.load();

    one.save({ ready: { claude: { at: 1, configs } }, failed: {} });
    two.save({ ready: { codex: { at: 2, configs } }, failed: {} });

    expect(Object.keys(fileProbes(home).load().ready).sort()).toEqual(['claude', 'codex']);
  });

  it('does not overwrite a newer answer from another host', () => {
    const home = mkdtempSync(join(tmpdir(), 'feega-models-'));
    const one = fileProbes(home);
    one.load();
    one.save({ ready: { claude: { at: 1, configs } }, failed: {} });
    const two = fileProbes(home);
    two.load();
    one.save({ ready: { claude: { at: 2, configs } }, failed: {} });
    two.save({ ready: { claude: { at: 1, configs }, codex: { at: 3, configs } }, failed: {} });

    expect(fileProbes(home).load().ready).toMatchObject({ claude: { at: 2 }, codex: { at: 3 } });
  });

  it('replaces the answer of one agent with its new state', () => {
    const home = mkdtempSync(join(tmpdir(), 'feega-models-'));
    const store = fileProbes(home);
    store.load();
    store.save({ ready: { claude: { at: 1, configs } }, failed: {} });
    store.save({ ready: {}, failed: { claude: { at: 2, count: 1, state: 'signed out' as never } } });

    const loaded = fileProbes(home).load();

    expect(loaded.ready).toEqual({});
    expect(loaded.failed.claude).toMatchObject({ state: 'signed out' });
  });
});
