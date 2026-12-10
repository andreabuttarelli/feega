import { chmod, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { install, withLegacyPeers } from './dev-server';
import { DepsOutcome } from './deps';
import { InstallPolicy } from './install-policy';

const CONFLICT = 'npm error code ERESOLVE\nnpm error Could not resolve dependency';
const LEGACY = '--legacy-peer-deps';
const hooks = () => ({ log: () => {}, installing: () => {}, waiting: () => {}, install: InstallPolicy.Auto, spawned: () => {}, declined: () => {}, signal: new AbortController().signal });
const savedPath = process.env.PATH;

afterEach(() => {
  process.env.PATH = savedPath;
});

describe('an npm install that stops on a peer dependency conflict', () => {
  it('is run again with legacy peer deps', () => {
    expect(withLegacyPeers(['npm', 'install'], CONFLICT)).toEqual(['npm', 'install', LEGACY]);
  });

  it('is not run again for another failure, a second time, or another package manager', () => {
    expect(withLegacyPeers(['npm', 'install'], 'npm error code E404')).toBeNull();
    expect(withLegacyPeers(['npm', 'install', LEGACY], CONFLICT)).toBeNull();
    expect(withLegacyPeers(['pnpm', 'install'], CONFLICT)).toBeNull();
  });

  it.skipIf(process.platform === 'win32')('installs once the retry is accepted', async () => {
    const bin = await mkdtemp(join(tmpdir(), 'feega-npm-'));
    const fake = `#!/usr/bin/env node\nif (process.argv.includes('${LEGACY}')) process.exit(0);\nconsole.error('npm error code ERESOLVE');\nprocess.exit(1);\n`;
    await writeFile(join(bin, 'npm'), fake);
    await chmod(join(bin, 'npm'), 0o755);
    process.env.PATH = `${bin}${delimiter}${savedPath}`;

    expect(await install(bin, ['npm', 'install'], hooks())).toBe(DepsOutcome.Installed);
  });
});
