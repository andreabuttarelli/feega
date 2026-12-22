import { describe, expect, it } from 'vitest';
import { plainTitle, refusalOf } from './plain-title';

describe('plain titles', () => {
  it.each(['one clear button on the hero', 'Answer Maya about teams', 'The pricing page is done', 'Make the headline shorter'])('accepts "%s"', (text) => {
    expect(refusalOf(text)).toBeNull();
  });

  it.each([
    ['feega_variant wants to change a design variant', 'tool name'],
    ['mcp__composio__GMAIL_SEND_EMAIL', 'tool name'],
    ['GMAIL_SEND_EMAIL', 'tool name'],
    ['Edited src/lib/Hero.svelte', 'path'],
    ['Changed Hero.svelte', 'path'],
    ['Updated .feega/views/team.json', 'path'],
    ['Proposal 3f9a1c2b is ready', 'id'],
    ['proposal:p1', 'id'],
    ['9b2f4c1e-1111-4222-8333-944455556666', 'id'],
    ['', 'empty']
  ])('refuses "%s" (%s)', (text) => {
    expect(refusalOf(text)).not.toBeNull();
  });

  it('asks the agent for words a person would say', () => {
    expect(refusalOf('Edited src/Hero.svelte')).toContain('plain words');
  });

  it('falls back to the given words when the title is not plain', () => {
    expect(plainTitle('Edited src/Hero.svelte', 'A change to the page')).toBe('A change to the page');
    expect(plainTitle('Shorter hero', 'A change to the page')).toBe('Shorter hero');
  });
});
