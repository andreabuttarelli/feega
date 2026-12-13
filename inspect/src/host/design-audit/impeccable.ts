import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { AuditScope, AuditState, type DesignAudit } from './design-audit';
import { parseFindings } from './parse-findings';

export type Ran = { stdout: string; stderr: string };

export type Exec = (args: string[], cwd: string) => Promise<Ran>;

const TIMEOUT_MS = 60_000;
const MAX_BUFFER = 16 * 1024 * 1024;
const NOT_INSTALLED = /could not determine executable|not found|ENOENT|E404/i;
const MOBILE_VIEWPORT = '390x844';

const BIN = join('node_modules', '.bin', process.platform === 'win32' ? 'impeccable.cmd' : 'impeccable');
const MISSING: Ran = { stdout: '', stderr: 'impeccable not found' };

export const spawnExec: Exec = (args, cwd) =>
  new Promise((done) => {
    const bin = join(cwd, BIN);
    if (!existsSync(bin)) {
      done(MISSING);
      return;
    }
    execFile(bin, args, { cwd, timeout: TIMEOUT_MS, maxBuffer: MAX_BUFFER }, (_error, stdout, stderr) => done({ stdout: String(stdout), stderr: String(stderr) }));
  });

const argsOf = (scope: AuditScope, url: string | undefined, mobile: boolean): string[] => {
  if (scope === AuditScope.Source) {
    return ['detect', '--json', '--changed'];
  }

  return ['detect', '--json', ...(mobile ? ['--viewport', MOBILE_VIEWPORT] : []), url ?? ''];
};

export function impeccableAudit(root: string, exec: Exec = spawnExec, mobile = false): DesignAudit {
  return {
    async run(scope, url) {
      const ran = await exec(argsOf(scope, url, mobile), root);
      const findings = parseFindings(ran.stdout, root);
      if (findings !== null) {
        return { state: AuditState.Ready, findings };
      }

      return { state: NOT_INSTALLED.test(ran.stderr) ? AuditState.Missing : AuditState.Failed, findings: [] };
    }
  };
}

export const installImpeccable = (root: string): Promise<void> =>
  new Promise((done) => {
    execFile('npm', ['install', '--save-dev', 'impeccable'], { cwd: root, timeout: TIMEOUT_MS * 3 }, () => done());
  });
