import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { API_URL } from './stack';
import { anonKey, fakeGithubAppKey, GOTRUE_JWT_SECRET, secretNamed, serviceKey } from './keys';
import { Port, ROOT, VERCEL_OUTPUT, urlOf } from './paths';
import { startOwned, stopOne, TOOL_PATH, waitFor } from './proc';
import { RELAY_SIGNING_SECRET } from './relay';

export type AppSettings = {
  orgId: string;
  archiveOrigin: string;
  supabaseOrigin: string;
  worldUrl: string;
  templateLetter: string;
  extra: Record<string, string | null>;
};

const APP_NAME = 'app';
const BUILD_MEMORY_MB = 7168;
const APP_READY_TIMEOUT_MS = 90_000;
const OK = 200;
const PRICE_MONTHLY = 'price_journey_monthly';
const PRICE_ANNUAL = 'price_journey_annual';
export const TELEMETRY_OFF = { FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' };

const run = (command: string, args: string[], env: Record<string, string> = {}): void => {
  execFileSync(command, args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, PATH: TOOL_PATH, ...TELEMETRY_OFF, ...env } });
};

const BUILT_FROM = join(VERCEL_OUTPUT, 'built-from');
const SOURCE_PATHS = ['src', 'npx', 'packages', 'mobile', 'relay', 'static', 'svelte.config.js', 'vite.config.ts', 'package.json'];
const COMMIT_CHARS = 10;
const CHANGES_CHARS = 8;

const gitOutput = (args: string[]): string => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', env: { ...process.env, PATH: TOOL_PATH } });

export function sourceStamp(): string {
  const commit = gitOutput(['rev-parse', 'HEAD']).trim().slice(0, COMMIT_CHARS);
  const changes = createHash('sha1').update(gitOutput(['diff', 'HEAD', '--', ...SOURCE_PATHS])).digest('hex').slice(0, CHANGES_CHARS);

  return `${commit}+${changes}`;
}

const builtFrom = (): string => (existsSync(BUILT_FROM) ? readFileSync(BUILT_FROM, 'utf8') : '');

export function buildApp(): void {
  const stamp = sourceStamp();
  const built = existsSync(join(VERCEL_OUTPUT, 'output/config.json')) && builtFrom() === stamp;
  console.log(`app build: source ${stamp}, ${built ? 'reused' : `built (was ${builtFrom() || 'unknown'})`}`);
  if (built) {
    return;
  }

  const env = { PUBLIC_SUPABASE_URL: API_URL, PUBLIC_SUPABASE_ANON_KEY: anonKey(), NODE_OPTIONS: `--max-old-space-size=${BUILD_MEMORY_MB}` };
  run('npx', ['svelte-kit', 'sync'], env);
  run('node', ['npx/build.mjs', '--release-version'], env);
  run('node', ['scripts/cloud-vm-assets.mjs'], env);
  run('npx', ['vite', 'build'], env);
  writeFileSync(BUILT_FROM, stamp);
}

const hostPackageOf = (letter: string): string => `/vercel/feega-host-0.9.1-${letter}.tgz`;

export const templateOf = (letter: string): string => `feega-base-0-9-1-${letter}`;

function envOf(settings: AppSettings): Record<string, string> {
  return {
    PUBLIC_SUPABASE_URL: settings.supabaseOrigin,
    JOURNEY_SUPABASE_LOCAL: API_URL,
    PUBLIC_SUPABASE_ANON_KEY: anonKey(),
    SUPABASE_SERVICE_ROLE_KEY: serviceKey(),
    SUPABASE_JWT_SECRET: GOTRUE_JWT_SECRET,
    APP_SECRET: 'journey-app-secret-not-production',
    CRON_SECRET: 'journey-cron-secret',
    FEEGA_CLOUD_SECRET: 'journey-cloud-secret',
    RELAY_SIGNING_SECRET,
    RELAY_HTTP_URL: urlOf(Port.Relay),
    RELAY_TICKETS: '1',
    SESSION_ORIGIN_TEMPLATE: `http://{sid}.localhost:${Port.Relay}`,
    SANDBOX_PROVIDER: 'agent37',
    AGENT37_API_KEY: secretNamed('AGENT37_API_KEY'),
    AGENT37_REGION: 'eu',
    AGENT37_TEMPLATE: templateOf(settings.templateLetter),
    SANDBOX_HOST_PACKAGE: hostPackageOf(settings.templateLetter),
    SANDBOX_SAVE_OUT: '1',
    SANDBOX_ORG_IDS: settings.orgId,
    SANDBOX_ARCHIVE_ORIGIN: settings.archiveOrigin,
    SANDBOX_DAILY_CAP_USD: '1',
    SANDBOX_MONTHLY_CAP_USD: '3',
    SPEND_DAILY_CAP_USD: '5',
    SPEND_MONTHLY_CAP_USD: '20',
    GITHUB_APP_ID: '424242',
    GITHUB_APP_CLIENT_ID: 'Iv1.journey',
    GITHUB_APP_CLIENT_SECRET: 'journey-gh-secret',
    GITHUB_APP_SLUG: 'feega-journey',
    GITHUB_APP_PRIVATE_KEY: fakeGithubAppKey(),
    STRIPE_PRICE_CLOUD_MONTHLY: PRICE_MONTHLY,
    STRIPE_PRICE_CLOUD_ANNUAL: PRICE_ANNUAL,
    ...TELEMETRY_OFF,
    JOURNEY_APP_OUTPUT: join(VERCEL_OUTPUT, 'output'),
    JOURNEY_APP_PORT: String(Port.App),
    JOURNEY_WORLD_URL: settings.worldUrl,
  };
}

function withExtras(base: Record<string, string>, extra: Record<string, string | null>): Record<string, string> {
  const merged: Record<string, string> = { ...base };
  Object.entries(extra).forEach(([key, value]) => (value === null ? delete merged[key] : (merged[key] = value)));

  return merged;
}

const LOOPBACK = '127.0.0.1';
const PORT_FREE_WAIT_MS = 15_000;
const PORT_POLL_MS = 250;

const portIsFree = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', () => resolve(false));
    probe.listen(port, LOOPBACK, () => probe.close(() => resolve(true)));
  });

async function freePortOrFail(port: number): Promise<void> {
  const deadline = Date.now() + PORT_FREE_WAIT_MS;
  while (!(await portIsFree(port))) {
    if (Date.now() > deadline) {
      throw new Error(`port ${port} is held by another program, not starting the app: it would serve old code`);
    }
    await new Promise((resolve) => setTimeout(resolve, PORT_POLL_MS));
  }
}

export async function startApp(settings: AppSettings): Promise<void> {
  await freePortOrFail(Port.App);
  const env = withExtras(envOf(settings), settings.extra);
  const here = join(ROOT, 'scripts/cloud-journey');
  startOwned(APP_NAME, 'node', ['--import', join(here, 'preload.mjs'), join(here, 'app-server.mjs')], { cwd: ROOT, env });
  await waitFor(APP_NAME, async () => (await fetch(`${urlOf(Port.App)}/login`)).status === OK, APP_READY_TIMEOUT_MS);
}

export const stopApp = (): Promise<void> => stopOne(APP_NAME);

export async function restartApp(settings: AppSettings): Promise<void> {
  await stopApp();
  await startApp(settings);
}
