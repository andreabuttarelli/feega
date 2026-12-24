import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { DeployTarget } from '../../messages';

export const DEPLOY_FILE: Record<DeployTarget, string> = {
  [DeployTarget.Production]: '.feega/deploy.sh',
  [DeployTarget.Staging]: '.feega/deploy-staging.sh'
};

const EXECUTABLE = 0o755;
const ADDRESS = /https?:\/\/[^\s"'<>]+/g;
const SH = 'sh';
const SH_EXE = 'sh.exe';
const GIT_SH = [
  ['usr', 'bin', SH_EXE],
  ['bin', SH_EXE]
] as const;

export type DeployResult = { ok: boolean; url: string | null; log: string[] };

export function deployScriptOf(root: string, target: DeployTarget): string | null {
  const file = join(root, DEPLOY_FILE[target]);

  return existsSync(file) ? readFileSync(file, 'utf8') : null;
}

export function saveDeploy(root: string, target: DeployTarget, script: string): void {
  const file = join(root, DEPLOY_FILE[target]);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, script);
  chmodSync(file, EXECUTABLE);
}

const firstExisting = (files: string[]): string | null => files.find((file) => existsSync(file)) ?? null;

const onPath = (name: string): string | null => firstExisting((process.env.PATH ?? '').split(delimiter).filter(Boolean).map((dir) => join(dir, name)));

const gitRoot = (): string | null => {
  try {
    return join(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '..', '..', '..');
  } catch {
    return null;
  }
};

const windowsSh = (): string | null => {
  const roots = [gitRoot(), process.env.ProgramFiles && join(process.env.ProgramFiles, 'Git'), process.env['ProgramFiles(x86)'] && join(process.env['ProgramFiles(x86)'], 'Git'), process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs', 'Git')].filter(
    (root): root is string => Boolean(root)
  );

  return firstExisting(roots.flatMap((root) => GIT_SH.map((parts) => join(root, ...parts))));
};

const deployShell = (): string => (process.platform === 'win32' ? (onPath(SH_EXE) ?? onPath(SH) ?? windowsSh() ?? SH) : SH);

export function runDeploy(root: string, target: DeployTarget): Promise<DeployResult> {
  const child = spawn(deployShell(), [DEPLOY_FILE[target]], { cwd: root, env: process.env });
  const log: string[] = [];
  let url: string | null = null;
  let settled = false;

  const follow = (line: string) => {
    url = line.match(ADDRESS)?.pop() ?? url;
    log.push(line);
  };
  createInterface({ input: child.stdout }).on('line', follow);
  createInterface({ input: child.stderr }).on('line', follow);

  return new Promise((resolve) => {
    const finish = (result: DeployResult) => {
      if (settled) {
        return;
      }
      settled = true;
      resolve(result);
    };
    child.on('error', (error) => finish({ ok: false, url: null, log: [...log, error.message] }));
    child.on('close', (code) => finish({ ok: code === 0, url: code === 0 ? url : null, log }));
  });
}
