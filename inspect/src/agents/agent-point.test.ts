import { describe, expect, it } from 'vitest';
import { parsePoint, targetSelector } from './agent-point';

describe('agent point', () => {
  it('uses the chat agent when the call names none', () => {
    expect(parsePoint(new URLSearchParams('route=/pricing&label=reading'), 'Designer')).toMatchObject({ agent: 'Designer', route: '/pricing', label: 'reading' });
  });

  it('refuses a point nobody owns', () => {
    expect(parsePoint(new URLSearchParams('route=/'), null)).toBeNull();
  });

  it('turns a source place into a selector that matches any column', () => {
    expect(targetSelector({ agent: 'a', file: 'src/Hero.svelte', line: 12 })).toBe('[data-feega-src^="src/Hero.svelte:12:"]');
  });

  it('prefers the selector the agent gave', () => {
    expect(targetSelector({ agent: 'a', selector: 'h1', file: 'x', line: 1 })).toBe('h1');
  });
});
