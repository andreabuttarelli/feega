import { describe, expect, it } from 'vitest';
import { tellingLine } from './telling-line';

describe('the line that says why an agent stopped', () => {
  it('skips npm noise and keeps the line that names the error', () => {
    const output = 'npm warn exec The following package was not found and will be installed\nnpm warn deprecated foo@1\nstarting codex\nError: unexpected status 401 Unauthorized: missing bearer token\n    at Client.request (client.js:10)\n';

    expect(tellingLine(output)).toBe('Error: unexpected status 401 Unauthorized: missing bearer token');
  });

  it('falls back to the last meaningful line when nothing says error', () => {
    expect(tellingLine('npm warn x\nlistening\nbye\n')).toBe('bye');
  });

  it('is empty when the agent printed nothing useful', () => {
    expect(tellingLine('npm warn x\n\n')).toBe('');
  });
});
