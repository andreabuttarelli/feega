import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { macWarm, type MacPort } from './dictation-macos';

describe('the warm helper on macOS', () => {
  it('is told which process hosts it, so it can leave when the host dies', async () => {
    const opened: string[][] = [];
    const port: MacPort = {
      platform: 'darwin',
      dir: mkdtempSync(join(tmpdir(), 'warm-')),
      exec: async (command, args) => {
        if (command === 'mkfifo') {
          writeFileSync(args[0], '');
        }
        if (command === 'open') {
          opened.push(args);
        }
      }
    };

    await macWarm(port, 'en-US')(() => undefined, '/tmp/take.caf');

    expect(opened[0]).toContain('--warm');
    expect(opened[0].slice(opened[0].indexOf('--host-pid'))[1]).toBe(String(process.pid));
  });
});
