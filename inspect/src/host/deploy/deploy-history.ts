import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { DeployTarget } from '../../messages';

export const HISTORY_FILE = '.feega/deploys.json';

export type Deploy = { url: string | null; at: number; by: string | null; commit: string | null };

type History = Partial<Record<DeployTarget, Deploy>>;

function historyOf(root: string): History {
  const file = join(root, HISTORY_FILE);
  if (!existsSync(file)) {
    return {};
  }
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as History;
  } catch {
    return {};
  }
}

export const lastDeploy = (root: string, target: DeployTarget): Deploy | null => historyOf(root)[target] ?? null;

export function recordDeploy(root: string, target: DeployTarget, deploy: Deploy): void {
  const file = join(root, HISTORY_FILE);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify({ ...historyOf(root), [target]: deploy }, null, 2)}\n`);
}
