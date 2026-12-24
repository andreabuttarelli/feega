import { describe, expect, it } from 'vitest';
import { errorView } from './error-line';

describe('errorView', () => {
  it('keeps a short cause whole', () => {
    expect(errorView('The agent is not installed.')).toEqual({ short: 'The agent is not installed.', details: null });
  });

  it('splits the first sentence from the rest', () => {
    expect(errorView('Could not start. spawn claude ENOENT at /usr/bin')).toEqual({ short: 'Could not start.', details: 'spawn claude ENOENT at /usr/bin' });
  });

  it('splits at the first line break', () => {
    expect(errorView('Request failed\nstack line 1\nstack line 2')).toEqual({ short: 'Request failed', details: 'stack line 1\nstack line 2' });
  });

  it('cuts a very long first sentence', () => {
    const view = errorView('x'.repeat(400));

    expect(view.short.length).toBeLessThanOrEqual(141);
    expect(view.details).toBe('x'.repeat(400));
  });
});
