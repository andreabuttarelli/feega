import { Runtime } from '$lib/cloud/client/runtime';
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

const allowedOrgs = (env: Env) => (env.SANDBOX_ORG_IDS ?? '').split(SEPARATOR).map((id) => id.trim()).filter(Boolean);

export function availabilityOf(orgId: string, env: Env): Availability {
  if (env.SANDBOX_KILL === KILL_ON) {
    return Availability.Killed;
  }
  const allowed = allowedOrgs(env);
  if (!allowed.includes(EVERY_ORG) && !allowed.includes(orgId)) {
    return Availability.NotAllowed;
  }

  return credentialsOf(env) ? Availability.Open : Availability.Unconfigured;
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
