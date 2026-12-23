import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SCRIPT = join(__dirname, 'verify-release.sh');
const VERSION = '0.8.2';
const SERVER = `require('http').createServer((q,r)=>r.end('ok')).listen(0,'127.0.0.1',function(){console.log('feega: editor ready on http://127.0.0.1:'+this.address().port+'  (Ctrl+C to stop)')})`;

function stubs(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'verify-stubs-'));
  for (const [name, body] of Object.entries(files)) {
    writeFileSync(join(dir, name), `#!/usr/bin/env bash\n${body}\n`);
    chmodSync(join(dir, name), 0o755);
  }

  return dir;
}

function call(fn: string, dir: string) {
  const env = { ...process.env, PATH: `${dir}:${process.env.PATH}`, GITHUB_STEP_SUMMARY: join(dir, 'summary'), GITHUB_REPOSITORY: 'o/r' };

  return spawnSync('bash', ['-c', `source "${SCRIPT}" ${VERSION}; ${fn}`], { env, encoding: 'utf8', timeout: 60_000 });
}

describe('verifying a release', () => {
  it('finds the version in a body larger than the pipe', () => {
    const dir = stubs({ curl: `printf 'v ${VERSION}\\n'; head -c 5000000 /dev/zero | tr '\\0' x` });

    expect(call('landing', dir).status).toBe(0);
    expect(call('mac_feed', dir).status).toBe(0);
  });

  it('does not find a version that is not there', () => {
    const dir = stubs({ curl: `head -c 5000000 /dev/zero | tr '\\0' x` });

    expect(call('landing', dir).status).not.toBe(0);
  });

  it('is not fooled by another server on the old fixed port', () => {
    const dir = stubs({
      npx: `if [[ "$*" == *--version* ]]; then echo ${VERSION}; exit 0; fi; echo "feega: editor ready on http://127.0.0.1:1  (Ctrl+C to stop)"; sleep 30`,
      curl: `echo 000; exit 7`,
    });

    expect(call('npx_answers', dir).status).not.toBe(0);
  });

  it('fails when the process dies', () => {
    const dir = stubs({ npx: `if [[ "$*" == *--version* ]]; then echo ${VERSION}; exit 0; fi; exit 3` });

    expect(call('npx_answers', dir).status).not.toBe(0);
  });

  it('fails when it runs another version', () => {
    const dir = stubs({ npx: `if [[ "$*" == *--version* ]]; then echo 0.0.1; exit 0; fi; node -e "${SERVER}"` });

    expect(call('npx_answers', dir).status).not.toBe(0);
  });

  it('passes on the address the CLI announces', () => {
    const dir = stubs({ npx: `if [[ "$*" == *--version* ]]; then echo ${VERSION}; exit 0; fi; exec node -e "${SERVER}"` });

    expect(call('npx_answers', dir).status).toBe(0);
  });

  it('waits 15 minutes for a slow npm', () => {
    const dir = stubs({});
    const seconds = call('echo $((POLL_SECONDS * POLL_ROUNDS))', dir).stdout.trim();

    expect(Number(seconds)).toBe(900);
  });
});
