import { describe, expect, it } from 'vitest';
import { pathOf, withPath } from './play-nav.svelte';

describe('play navigation', () => {
  it('reads the path of the frame url', () => {
    expect(pathOf('http://127.0.0.1:5173/about?x=1')).toBe('/about');
  });

  it('moves the frame url to a new path and keeps its other params', () => {
    expect(withPath('http://127.0.0.1:5173/?feega=1', '/pricing')).toBe('http://127.0.0.1:5173/pricing?feega=1');
  });
});
