import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('a chat panel', () => {
  it('leaves the tiles to the main chat column', () => {
    expect(readFileSync(new URL('./ChatPanels.svelte', import.meta.url), 'utf8')).not.toContain('ChatStrip');
    expect(readFileSync(new URL('./ChatColumn.svelte', import.meta.url), 'utf8')).toContain('<ChatStrip');
  });
});
