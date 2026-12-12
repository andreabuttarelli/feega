import { describe, expect, it } from 'vitest';
import { resolveColour } from './design-colour';

const table = new Map([
  ['--muted-foreground', 'oklch(0.552 0.016 285.938)'],
  ['--text-muted', 'var(--muted-foreground)'],
  ['--alias', 'var(--text-muted)'],
  ['--loop-a', 'var(--loop-b)'],
  ['--loop-b', 'var(--loop-a)']
]);

describe('resolveColour', () => {
  it('returns a plain colour as it is', () => {
    expect(resolveColour('#ff6a1a', table)).toBe('#ff6a1a');
  });

  it('paints oklch as it is', () => {
    expect(resolveColour('oklch(0.552 0.016 285.938)', table)).toBe('oklch(0.552 0.016 285.938)');
  });

  it('follows a chain of references to the final colour', () => {
    expect(resolveColour('var(--alias)', table)).toBe('oklch(0.552 0.016 285.938)');
  });

  it('uses the fallback of a missing reference', () => {
    expect(resolveColour('var(--nope, #fff)', table)).toBe('#fff');
  });

  it('gives up on a missing reference', () => {
    expect(resolveColour('var(--nope)', table)).toBeNull();
  });

  it('gives up on a reference loop', () => {
    expect(resolveColour('var(--loop-a)', table)).toBeNull();
  });
});
