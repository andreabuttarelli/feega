import { describe, expect, it } from 'vitest';
import type { Pick } from '../messages';
import { pickOfText, textFateOf, textSessionIn, TextFate } from './board-text-edit';

const pickAt = (file: string, line: number): Pick => ({ source: { file, line, col: 3 }, instanceIndex: 4 }) as Pick;

describe('a text edit inside a board', () => {
  it('is written when typing ends in the view it started in', () => {
    expect(textFateOf(textSessionIn('view-a'), 'view-a')).toBe(TextFate.Write);
  });

  it('is refused when item A was picked and item B is now the one inside', () => {
    expect(textFateOf(textSessionIn('poster'), 'view-b')).toBe(TextFate.Moved);
  });

  it('is refused when the item was removed while typing', () => {
    expect(textFateOf(textSessionIn('view-a'), null)).toBe(TextFate.Moved);
  });

  it('is written when it did not start from a board', () => {
    expect(textFateOf(null, null)).toBe(TextFate.Write);
  });

  it('keeps one page apart from another: two views of one page are two items', () => {
    expect(textFateOf(textSessionIn('view-a'), 'view-a2')).toBe(TextFate.Moved);
  });

  it('uses the pick only when it is the element that was typed in', () => {
    const heading = 'src/routes/pricing/+page.svelte:35:3';

    expect(pickOfText(pickAt('poster.svelte', 9), heading)).toBeNull();
    expect(pickOfText(pickAt('src/routes/pricing/+page.svelte', 35), heading)?.instanceIndex).toBe(4);
    expect(pickOfText(null, heading)).toBeNull();
  });
});
