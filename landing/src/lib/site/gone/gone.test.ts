import { describe, expect, it } from 'vitest';
import { isGone } from './gone';
import { GET } from '../../../routes/[...page=gone]/+server';
import { match } from '../../../params/gone';

describe('pages of the retired product', () => {
  it('are gone, so search engines drop them instead of reading a redirect to the home', () => {
    expect(isGone('spotify-canvas-maker')).toBe(true);
    expect(isGone('claymation-ai')).toBe(true);
    expect(isGone('work/voltage')).toBe(true);
    expect(match('work/nova')).toBe(true);
  });

  it('leave current pages alone', () => {
    expect(isGone('pricing')).toBe(false);
    expect(isGone('alternatives/design-handoff')).toBe(false);
    expect(isGone('workflows')).toBe(false);
    expect(isGone('design-in-your-codebase')).toBe(false);
  });

  it('answer 410 and ask not to be indexed', async () => {
    const response = await GET();

    expect(response.status).toBe(410);
    expect(response.headers.get('x-robots-tag')).toBe('noindex');
  });
});
