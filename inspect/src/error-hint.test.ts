import { describe, expect, it } from 'vitest';
import { MAX_HINT, anonymised, errorOnce, hintOf } from './error-hint';

describe('an error message made anonymous', () => {
  it.each([
    ['cannot read /Users/andrea/code/app/src/a.ts', 'cannot read <path>'],
    ['cannot read C:\\Users\\andrea\\app\\a.ts', 'cannot read <path>'],
    ['Failed to fetch https://example.com/api/me?token=abc', 'Failed to fetch <url>'],
    ['mail andrea@example.com failed', 'mail <email> failed'],
    ['item 42 of 1000 is missing', 'item # of # is missing'],
    ['Cannot read properties of undefined (reading \'map\')', 'Cannot read properties of undefined (reading \'map\')']
  ])('%s', (message, expected) => {
    expect(anonymised(message)).toBe(expected);
  });

  it('is cut to the limit on one line', () => {
    const out = anonymised(`first\nsecond ${'x'.repeat(300)}`);

    expect(out).not.toContain('\n');
    expect(out.length).toBeLessThanOrEqual(MAX_HINT);
  });
});

describe('the hint sent with a webview error', () => {
  it('names the source file by its basename and the anonymous message', () => {
    expect(hintOf(new TypeError('x is not a function at /Users/me/app/Panel.svelte:12'), 'https://host/assets/Panel.svelte?v=3')).toBe('Panel.svelte: x is not a function at <path>');
  });

  it('reads the file from the stack when the event has none', () => {
    const error = new Error('boom');
    error.stack = 'Error: boom\n    at run (http://localhost:5173/src/lib/Card.svelte?t=1:20:5)';

    expect(hintOf(error, undefined)).toBe('Card.svelte: boom');
  });

  it('is just the message when no file is known', () => {
    const error = new Error('boom');
    error.stack = 'Error: boom';

    expect(hintOf(error, undefined)).toBe('boom');
  });

  it('has nothing for a thrown non-error', () => {
    expect(hintOf('secret /Users/me', undefined)).toBeUndefined();
    expect(hintOf(undefined, undefined)).toBeUndefined();
  });
});

describe('the same error in one session', () => {
  it('is reported once however many times it happens', () => {
    const once = errorOnce();

    const sent = Array.from({ length: 2054 }, () => once('TypeError.other', 'a.ts: x')).filter(Boolean);

    expect(sent).toHaveLength(1);
  });

  it('reports a different error again', () => {
    const once = errorOnce();

    expect([once('TypeError.other', 'a'), once('TypeError.other', 'b'), once('Error.other', 'a')]).toEqual([true, true, true]);
  });

  it('stays bounded when every error is new', () => {
    const once = errorOnce();

    const sent = Array.from({ length: 500 }, (_, i) => once('Error.other', `m${i}`)).filter(Boolean);

    expect(sent.length).toBeLessThan(500);
  });
});
