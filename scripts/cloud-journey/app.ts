import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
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

export function buildApp(): void {
  if (existsSync(join(VERCEL_OUTPUT, 'output/config.json'))) {
    return;
  }

  const env = { PUBLIC_SUPABASE_URL: API_URL, PUBLIC_SUPABASE_ANON_KEY: anonKey(), NODE_OPTIONS: `--max-old-space-size=${BUILD_MEMORY_MB}` };
  run('npx', ['svelte-kit', 'sync'], env);
  run('node', ['npx/build.mjs', '--release-version'], env);
  run('node', ['scripts/cloud-vm-assets.mjs'], env);
  run('npx', ['vite', 'build'], env);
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

export async function startApp(settings: AppSettings): Promise<void> {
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
