import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { releaseVersionOf, versionToBuild } from '../release-version.mjs';

const answering = (body: unknown, ok = true) => async () => ({ ok, json: async () => body }) as Response;

describe('releaseVersionOf', () => {
  it('takes the version published on npm, not the one in the repo', async () => {
    expect(await releaseVersionOf({ fetch: answering({ version: '0.5.7' }), fallback: '0.3.0' })).toBe('0.5.7');
  });

  it('falls back to the repo version when npm is unreachable', async () => {
    const down = async () => Promise.reject(new Error('offline'));
    expect(await releaseVersionOf({ fetch: down, fallback: '0.3.0' })).toBe('0.3.0');
  });

  it('falls back when npm answers with something else', async () => {
    expect(await releaseVersionOf({ fetch: answering({}), fallback: '0.3.0' })).toBe('0.3.0');
    expect(await releaseVersionOf({ fetch: answering({ version: '0.5.7' }, false), fallback: '0.3.0' })).toBe('0.3.0');
  });
});

describe('versionToBuild', () => {
  const tagged = (name: string) => ({ GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: name });

  it('takes the version it is told to stamp', async () => {
    expect(await versionToBuild({ argv: ['--version=0.6.1'], env: {}, fallback: '0.3.0' })).toBe('0.6.1');
  });

  it('keeps the repo version on a build that is no release', async () => {
    expect(await versionToBuild({ argv: [], env: {}, fallback: '0.3.0' })).toBe('0.3.0');
  });

  it.each([
    ['desktop-v0.6.1', '0.6.1'],
    ['vscode-v0.6.1', '0.6.1'],
    ['v0.6.1', '0.6.1']
  ])('accepts a build stamped with its tag %s', async (name, version) => {
    expect(await versionToBuild({ argv: [`--version=${version}`], env: tagged(name), fallback: '0.3.0' })).toBe(version);
  });

  it('refuses a tagged build that would report the placeholder version', async () => {
    await expect(versionToBuild({ argv: [], env: tagged('desktop-v0.6.1'), fallback: '0.3.0' })).rejects.toThrow('0.3.0 is not the tag version 0.6.1');
  });
});

describe('the desktop release workflow', () => {
  const workflow = readFileSync(fileURLToPath(new URL('../../.github/workflows/desktop-release.yml', import.meta.url)), 'utf8');

  it('stamps the tag version before anything is built', () => {
    expect(workflow.indexOf('Version from the tag')).toBeGreaterThan(-1);
    expect(workflow.indexOf('Version from the tag')).toBeLessThan(workflow.indexOf('npm run build'));
  });
});
