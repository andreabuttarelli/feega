import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { envOpenCodeKeyStore } from './opencode-key';
import { clearPlansIfOff, memoryPlanOwnerStore } from './plan-login';

describe('clearPlansIfOff', () => {
  it('does nothing outside Cloud or without a saved owner', async () => {
    const run = vi.fn(async () => 0);

    expect(await clearPlansIfOff({ isCloud: false, owner: memoryPlanOwnerStore('ada'), run })).toBe(false);
    expect(await clearPlansIfOff({ isCloud: true, owner: memoryPlanOwnerStore(null), run })).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it('keeps the owner until every logout is confirmed', async () => {
    const owner = memoryPlanOwnerStore('ada');
    const failing = vi.fn(async (cmd: string, args: string[]) => (cmd === 'claude' && args.includes('status') ? 0 : cmd === 'claude' ? 1 : 0));

    expect(await clearPlansIfOff({ isCloud: true, owner, run: failing, hasCommand: () => true })).toBe(false);
    expect(owner.read()).toBe('ada');

    const ok = vi.fn(async () => 0);
    expect(await clearPlansIfOff({ isCloud: true, owner, run: ok, hasCommand: () => true })).toBe(true);
    expect(owner.read()).toBeNull();
  });

  it('clears saved OpenCode keys even when opencode binary is absent', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'feega-clear-plans-'));
    try {
      const env = { XDG_DATA_HOME: dir };
      const store = envOpenCodeKeyStore(env)!;
      store.write('anthropic', 'sk-ant-123456');
      const owner = memoryPlanOwnerStore('ada');

      expect(await clearPlansIfOff({ isCloud: true, owner, run: async () => 0, env: () => env, hasCommand: () => false })).toBe(true);
      expect(store.connected()).toEqual([]);
      expect(owner.read()).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
