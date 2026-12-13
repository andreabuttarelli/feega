import { existsSync } from 'node:fs';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import UseCases from './UseCases.svelte';
import { TabKey, USE_CASES, tabAfterKey } from './use-cases';

const LAST = USE_CASES.length - 1;
const MAX_WORDS = 3;

describe('hero use cases', () => {
  it('moves right and wraps from the last tab to the first', () => {
    expect(tabAfterKey(0, TabKey.Next, USE_CASES.length)).toBe(1);
    expect(tabAfterKey(LAST, TabKey.Next, USE_CASES.length)).toBe(0);
  });

  it('moves left and wraps from the first tab to the last', () => {
    expect(tabAfterKey(1, TabKey.Previous, USE_CASES.length)).toBe(0);
    expect(tabAfterKey(0, TabKey.Previous, USE_CASES.length)).toBe(LAST);
  });

  it('jumps to the ends with home and end', () => {
    expect(tabAfterKey(2, TabKey.First, USE_CASES.length)).toBe(0);
    expect(tabAfterKey(1, TabKey.Last, USE_CASES.length)).toBe(LAST);
  });

  it('ignores other keys', () => {
    expect(tabAfterKey(2, 'a', USE_CASES.length)).toBe(2);
  });

  it('labels are one to three lowercase words', () => {
    for (const { label } of USE_CASES) {
      expect(label).toBe(label.toLowerCase());
      expect(label.split(' ').length).toBeLessThanOrEqual(MAX_WORDS);
    }
  });

  it('every screenshot exists on disk', () => {
    expect(USE_CASES.every((shot) => existsSync(`static${shot.src}`))).toBe(true);
  });

  it('renders a tablist with the first tab selected and only its image eager', () => {
    const { body } = render(UseCases);

    expect(body).toContain('role="tablist"');
    expect(body.match(/aria-selected="true"/g)).toHaveLength(1);
    expect(body.match(/loading="eager"/g)).toHaveLength(1);
    expect(body.match(/loading="lazy"/g)).toHaveLength(USE_CASES.length - 1);
    expect(body.match(/<img[^>]* alt="[^"]+"/g)).toHaveLength(USE_CASES.length);
  });
});
