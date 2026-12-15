import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';

export const DEPLOY_FILE = '.feega/deploy.sh';

const EXECUTABLE = 0o755;
const ADDRESS = /https?:\/\/[^\s"'<>]+/g;

export type DeployResult = { ok: boolean; url: string | null };

export function deployScriptOf(root: string): string | null {
  const file = join(root, DEPLOY_FILE);

  return existsSync(file) ? readFileSync(file, 'utf8') : null;
}

export function saveDeploy(root: string, script: string): void {
  const file = join(root, DEPLOY_FILE);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, script);
  chmodSync(file, EXECUTABLE);
}

export function runDeploy(root: string, online: (line: string) => void): Promise<DeployResult> {
  const child = spawn('sh', [DEPLOY_FILE], { cwd: root, env: process.env });
  let url: string | null = null;

  const follow = (line: string) => {
    url = line.match(ADDRESS)?.pop() ?? url;
    online(line);
  };
  createInterface({ input: child.stdout }).on('line', follow);
  createInterface({ input: child.stderr }).on('line', follow);

  return new Promise((resolve) => {
    child.on('error', () => resolve({ ok: false, url: null }));
    child.on('close', (code) => resolve(code === 0 ? { ok: true, url } : { ok: false, url: null }));
  });
}
