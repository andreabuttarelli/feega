import { Runtime } from '$lib/cloud/client/runtime';
import { Agent37Region } from './agent37-provider';
import { isImageTarball } from './host-package';
import { AGENT37_BASE_TEMPLATE } from './limits';
import { ProviderKind } from './provider';
import type { Credentials } from './vercel-provider';

export type Env = Record<string, string | undefined>;

export enum Availability {
  Open = 'open',
  NotAllowed = 'not_allowed',
  Killed = 'killed',
  Unconfigured = 'unconfigured'
}

export type Caps = { dailyMicros: number; monthlyMicros: number };

const SEPARATOR = ',';
const EVERY_ORG = '*';
const KILL_ON = '1';
const BROWSER_DEFAULT = 'browser';
const MICROS_PER_DOLLAR = 1_000_000;
const DEFAULT_DAILY_USD = 2;
const DEFAULT_MONTHLY_USD = 20;

export function credentialsOf(env: Env): Credentials | null {
  const { VERCEL_SANDBOX_TOKEN: token, VERCEL_SANDBOX_TEAM_ID: teamId, VERCEL_SANDBOX_PROJECT_ID: projectId } = env;

  return token && teamId && projectId ? { token, teamId, projectId } : null;
}

export function providerKindOf(env: Env): ProviderKind {
  return env.SANDBOX_PROVIDER === ProviderKind.Agent37 ? ProviderKind.Agent37 : ProviderKind.Vercel;
}

export const agent37KeyOf = (env: Env): string | null => env.AGENT37_API_KEY || null;

export const agent37TemplateOf = (env: Env): string => env.AGENT37_TEMPLATE || AGENT37_BASE_TEMPLATE;

export const agent37RegionOf = (env: Env): Agent37Region => Object.values(Agent37Region).find((region) => region === env.AGENT37_REGION) ?? Agent37Region.Eu;

const CONFIGURED: Record<ProviderKind, (env: Env) => boolean> = {
  [ProviderKind.Vercel]: (env) => credentialsOf(env) !== null,
  [ProviderKind.Agent37]: (env) => agent37KeyOf(env) !== null && isImageTarball(env.SANDBOX_HOST_PACKAGE)
};

const allowedOrgs = (env: Env) => (env.SANDBOX_ORG_IDS ?? '').split(SEPARATOR).map((id) => id.trim()).filter(Boolean);

export function availabilityOf(orgId: string, env: Env): Availability {
  if (env.SANDBOX_KILL === KILL_ON) {
    return Availability.Killed;
  }
  const allowed = allowedOrgs(env);
  if (!allowed.includes(EVERY_ORG) && !allowed.includes(orgId)) {
    return Availability.NotAllowed;
  }

  return CONFIGURED[providerKindOf(env)](env) ? Availability.Open : Availability.Unconfigured;
}

function microsOf(value: string | undefined, fallbackUsd: number): number {
  const dollars = Number(value);
  const usable = Number.isFinite(dollars) && dollars > 0 ? dollars : fallbackUsd;

  return Math.round(usable * MICROS_PER_DOLLAR);
}

export function capsOf(env: Env): Caps {
  return {
    dailyMicros: microsOf(env.SANDBOX_DAILY_CAP_USD, DEFAULT_DAILY_USD),
    monthlyMicros: microsOf(env.SANDBOX_MONTHLY_CAP_USD, DEFAULT_MONTHLY_USD)
  };
}

export const defaultRuntimeOf = (env: Env): Runtime.Sandbox | Runtime.BrowserVm => (env.CLOUD_DEFAULT_RUNTIME === BROWSER_DEFAULT ? Runtime.BrowserVm : Runtime.Sandbox);
