import { expect, it, vi } from 'vitest';
import { agentWarm } from './warm';

it('starts again after a start that failed', async () => {
  const start = vi.fn<(dir: string) => Promise<string | null>>().mockResolvedValueOnce(null).mockResolvedValueOnce('up');
  const warm = agentWarm({ start, stop: () => undefined });

  expect(await warm.ensure('/copy')).toBeNull();
  expect(await warm.ensure('/copy')).toBe('up');
});
