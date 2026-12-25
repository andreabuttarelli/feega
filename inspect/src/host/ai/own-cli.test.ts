import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findOwnCli, primeOwnCli } from './own-cli';

const SPEC = { binary: 'fake-cli', env: 'FAKE_CLI', minimum: '1.0.0', bundled: '1.0.0' };

describe.skipIf(process.platform === 'win32')('the version probe of the own CLI', () => {
  it('runs the binary once, off the event loop, so the first connect does not block on it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'own-cli-'));
    const log = join(dir, 'runs');
    writeFileSync(join(dir, SPEC.binary), `#!/bin/sh\necho run >> "${log}"\necho 2.3.4\n`);
    chmodSync(join(dir, SPEC.binary), 0o755);

    await primeOwnCli(SPEC, [dir]);

    expect(findOwnCli(SPEC, [dir])?.version).toBe('2.3.4');
    expect(readFileSync(log, 'utf8')).toBe('run\n');
  });
});
