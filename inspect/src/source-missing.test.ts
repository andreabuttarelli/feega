import { describe, expect, it } from 'vitest';
import { ATTACHED_NOTICE, clickMiss, noticeOf, startupHint, terminalLine } from './source-missing';

describe('clickMiss', () => {
  it('says the source cannot be found and gives a next step', () => {
    const text = clickMiss('astro');

    expect(text).toContain("Feega can't find the source for this element");
    expect(text).toMatch(/restart|update/i);
  });

  it('gives the same message for a framework it has no row for', () => {
    expect(clickMiss('some-new-framework')).toContain("Feega can't find the source for this element");
    expect(clickMiss(null)).toContain("Feega can't find the source for this element");
  });
});

describe('startupHint', () => {
  it('names the framework', () => {
    expect(startupHint('astro')).toContain('Astro');
    expect(startupHint('sveltekit')).toContain('SvelteKit');
  });

  it('names no framework when it is unknown', () => {
    expect(startupHint(null)).not.toMatch(/undefined|null/);
  });
});

describe('terminalLine', () => {
  it('is one line naming the framework', () => {
    const line = terminalLine('astro');

    expect(line).toContain('Astro');
    expect(line).not.toContain('\n');
  });
});

describe('noticeOf', () => {
  it('says selecting works and editing needs the plugin when the page is attached and untagged', () => {
    expect(noticeOf('vite', true)).toBe(ATTACHED_NOTICE);
    expect(ATTACHED_NOTICE).toBe("Attached to a dev server Feega didn't start: selecting works, editing needs Feega's plugin or Let Feega start it.");
  });

  it('keeps the startup hint when nothing was guessed', () => {
    expect(noticeOf('vite', false)).toBe(startupHint('vite'));
  });
});
