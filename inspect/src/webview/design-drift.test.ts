import { describe, expect, it } from 'vitest';
import type { DriftView } from '../messages';
import { badgeLabel, driftFor, placeLabel, sourceOf, styleBadge, totalLabel, unlinkedTotal } from './design-drift';

const occurrence = { file: 'src/Hero.svelte', line: 12, col: 18, literal: '#fff', replacement: 'var(--white)' };
const view: DriftView = { excepted: 0, styles: [{ token: '--white', value: '#fff', occurrences: [occurrence, occurrence], excepted: [] }, { token: '--ink', value: '#111', occurrences: [occurrence], excepted: [] }] };

describe('design drift labels', () => {
  it('totals the unlinked colours of every style', () => {
    expect(unlinkedTotal(view)).toBe(3);
    expect(unlinkedTotal(null)).toBe(0);
  });

  it('words the total in singular and plural', () => {
    expect([totalLabel(1), totalLabel(12)]).toEqual(['1 unlinked colour', '12 unlinked colours']);
  });

  it('words the badge of a swatch', () => {
    expect(badgeLabel(5)).toBe('5 unlinked');
  });

  it('finds the occurrences of a token', () => {
    expect(driftFor(view, '--ink')?.occurrences).toHaveLength(1);
    expect(driftFor(view, '--none')).toBeNull();
  });

  it('shows the place as file:line and opens it at the column', () => {
    expect(placeLabel(occurrence)).toBe('src/Hero.svelte:12');
    expect(sourceOf(occurrence)).toEqual({ file: 'src/Hero.svelte', line: 12, col: 18 });
  });

  it('words the badge by what the style still has to offer', () => {
    expect(styleBadge(view.styles[0])).toBe('2 unlinked');
    expect(styleBadge({ ...view.styles[0], occurrences: [], excepted: [occurrence] })).toBe('1 excepted');
  });
});
