import { describe, expect, it } from 'vitest';
import { managerBins, mergePaths } from './tool-path';

describe('tool path', () => {
  it('puts login entries first and keeps the current ones once', () => {
    expect(mergePaths('/opt/homebrew/bin:/usr/bin', '/usr/bin:/bin')).toBe('/opt/homebrew/bin:/usr/bin:/bin');
  });

  it('lists the bins of volta, fnm, asdf and nodenv', async () => {
    const bins = await managerBins('/h', async () => []);

    expect(bins).toEqual(['/h/.volta/bin', '/h/.local/share/fnm/aliases/default/bin', '/h/.asdf/shims', '/h/.nodenv/shims']);
  });
});
