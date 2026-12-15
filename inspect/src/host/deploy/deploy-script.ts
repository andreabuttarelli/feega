import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { DeployTarget } from '../../messages';

export const DEPLOY_FILE: Record<DeployTarget, string> = {
  [DeployTarget.Production]: '.feega/deploy.sh',
  [DeployTarget.Staging]: '.feega/deploy-staging.sh'
};

const EXECUTABLE = 0o755;
const ADDRESS = /https?:\/\/[^\s"'<>]+/g;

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

export function runDeploy(root: string, target: DeployTarget): Promise<DeployResult> {
  const child = spawn('sh', [DEPLOY_FILE[target]], { cwd: root, env: process.env });
  const log: string[] = [];
  let url: string | null = null;

  const follow = (line: string) => {
    url = line.match(ADDRESS)?.pop() ?? url;
    log.push(line);
  };
  createInterface({ input: child.stdout }).on('line', follow);
  createInterface({ input: child.stderr }).on('line', follow);

  return new Promise((resolve) => {
    child.on('error', () => resolve({ ok: false, url: null, log }));
    child.on('close', (code) => resolve({ ok: code === 0, url: code === 0 ? url : null, log }));
  });
}
