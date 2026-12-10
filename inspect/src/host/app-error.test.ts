import { describe, expect, it } from 'vitest';
import { appErrorReport, isServerError } from './app-error';

describe('an app that answers with a server error', () => {
  it.each([
    [200, false],
    [404, false],
    [500, true],
    [503, true]
  ])('status %i is a server error: %s', (status, expected) => {
    expect(isServerError(status)).toBe(expected);
  });

  it('shows the last error lines of the dev server and says what happens next', () => {
    const output = ['VITE v6 ready', '[nitro] error: STRIPE_API_KEY is required', '    at plugin (/x/server/plugins/stripe.ts:3:9)', '    at run (/x/node_modules/nitro/run.js:10:1)'].join('\n');

    const report = appErrorReport(500, output);

    expect(report).toContain('The app answers with HTTP 500.');
    expect(report).toContain('STRIPE_API_KEY is required');
    expect(report).not.toContain('VITE v6 ready');
    expect(report).toContain('Fix it and the page reloads.');
  });

  it('still says so when the dev server printed nothing', () => {
    expect(appErrorReport(500, '')).toBe('The app answers with HTTP 500. The dev server printed no error. Fix it and the page reloads.');
  });
});
