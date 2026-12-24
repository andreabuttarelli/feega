import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const WORKDIR = join(tmpdir(), 'feega-journey-stack');
const PROJECT_ID = 'feega-journey';
const PORT_SHIFT = 5000;
const DATABASE_PORT = 54322 + PORT_SHIFT;
const API_PORT = 54321 + PORT_SHIFT;
const OFF = ['studio', 'inbucket'];
const SWITCH_ON_SQL = 'docs/runbooks/agent37-switch-on.sql';
const TOOL_PATH = `${process.env.PATH}:${join(homedir(), '.orbstack/bin')}:/opt/homebrew/bin`;

export const DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${DATABASE_PORT}/postgres`;
export const API_URL = `http://127.0.0.1:${API_PORT}`;

const run = (command: string, args: string[], env: Record<string, string> = {}): string => execFileSync(command, args, { encoding: 'utf8', env: { ...process.env, PATH: TOOL_PATH, ...env }, cwd: ROOT });

export function configOf(): string {
  const source = readFileSync(join(ROOT, 'supabase/config.toml'), 'utf8');
  const shifted = source
    .replace('project_id = "feega"', `project_id = "${PROJECT_ID}"`)
    .replace(/^(port|shadow_port) = (\d+)$/gm, (_line, key: string, port: string) => `${key} = ${Number(port) + PORT_SHIFT}`);

  return OFF.reduce((text, section) => text.replace(new RegExp(`(\\[${section}\\][^\\[]*?)enabled = true`), '$1enabled = false'), shifted);
}

export function up(): void {
  mkdirSync(join(WORKDIR, 'supabase'), { recursive: true });
  writeFileSync(join(WORKDIR, 'supabase/config.toml'), configOf());

  run('supabase', ['start', '--workdir', WORKDIR]);
  run('psql', [DATABASE_URL, '-q', '-f', join(ROOT, 'scripts/cloud-journey/stripe-stub.sql')]);
  migrate();
}

const migrate = (): string => run('node', ['scripts/db-migrate.mjs'], { DATABASE_URL });

export const applySwitchOn = (): string => run('psql', [DATABASE_URL, '-q', '-v', 'ON_ERROR_STOP=1', '-f', join(ROOT, SWITCH_ON_SQL)]);

export function ensureDatabase(): void {
  migrated() ? migrate() : up();
  applySwitchOn();
}

export function down(): void {
  run('supabase', ['stop', '--workdir', WORKDIR, '--no-backup']);
}

export const migrated = (): boolean => {
  try {
    return run('psql', [DATABASE_URL, '-tAc', "select to_regclass('public.cloud_sandboxes') is not null and to_regclass('public.billing_subscriptions') is not null"]).trim() === 't';
  } catch {
    return false;
  }
};
