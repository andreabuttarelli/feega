import { describe, expect, it } from 'vitest';
import { differing, plainTexts } from './plain-text';

describe('the words of a page, without its markup', () => {
  it('keeps what a visitor reads and drops tags, scripts, styles and expressions', () => {
    const page = '<script>let a = 1;</script>\n<h1 class="x">Pricing</h1>\n<p>One plan {price} for every studio.</p>\n<style>h1 { color: red }</style>';

    expect(plainTexts(page)).toEqual(['Pricing', 'One plan for every studio.']);
  });

  it('shows only the lines that differ between two versions', () => {
    const here = '<h1>Pricing</h1>\n<p>One plan for every studio.</p>\n<p>Same</p>';
    const there = '<h1>Plans</h1>\n<p>One plan for every team.</p>\n<p>Same</p>';

    expect(differing(here, there)).toEqual({ here: ['Pricing', 'One plan for every studio.'], there: ['Plans', 'One plan for every team.'] });
  });

  it('says nothing for a file that is not text', () => {
    expect(plainTexts('PNG\0\0data')).toEqual([]);
  });
});
