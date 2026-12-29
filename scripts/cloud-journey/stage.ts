import type { AppSettings } from './app';
import type { Ledger } from './agent37-world';
import type { GithubWorld } from './github-world';
import type { Image } from './image';
import type { Api, Person } from './person';
import { sql } from './person';
import { Port, urlOf } from './paths';

export type Stage = {
  person: Person;
  api: Api;
  orgId: string;
  projectId: string;
  repo: string;
  settings: AppSettings;
  ledger: Ledger;
  github: GithubWorld;
  appTunnel: string;
  relayTunnel: string;
  restart: (change: Restart) => Promise<void>;
};

export type Restart = { image?: Image; extra?: Record<string, string | null> };

export type Done = { note: string; shot: string | null; complete?: boolean };

export type Step = (stage: Stage) => Promise<Done>;

export type SandboxRow = { id: string; state: string; providerName: string; startedAt: string; stoppedAt: string; lastActivityAt: string };

const CRON_SECRET = 'journey-cron-secret';
const CRON_PERIOD_MS = 5 * 60_000;
const REAP_PATH = '/api/v1/cloud/sandbox/reap';
const FIELD = '|';

export async function reapOnce(): Promise<Record<string, number>> {
  const response = await fetch(`${urlOf(Port.App)}${REAP_PATH}`, { headers: { authorization: `Bearer ${CRON_SECRET}` } });

  return (await response.json()) as Record<string, number>;
}

export const untilNextTickMs = (nowMs: number): number => CRON_PERIOD_MS - (nowMs % CRON_PERIOD_MS);

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function reapOnProductionSchedule(done: () => boolean, timeoutMs: number): Promise<number> {
  const startedMs = Date.now();
  let ticks = 0;
  while (!done() && Date.now() - startedMs < timeoutMs) {
    await sleep(Math.min(untilNextTickMs(Date.now()), timeoutMs - (Date.now() - startedMs)));
    await reapOnce();
    ticks += 1;
  }

  return ticks;
}

export function sandboxOf(projectId: string): SandboxRow | null {
  const row = sql(`select id, state, provider_name, coalesce(started_at::text,''), coalesce(stopped_at::text,''), coalesce(last_activity_at::text,'') from cloud_sandboxes where project_id='${projectId}'`);
  if (!row) {
    return null;
  }

  const [id, state, providerName, startedAt, stoppedAt, lastActivityAt] = row.split(FIELD);

  return { id, state, providerName, startedAt, stoppedAt, lastActivityAt };
}

export type SessionBooked = { costMicros: number; durationMs: number | null; stopped: boolean };

export function sessionsOf(projectId: string): SessionBooked[] {
  const rows = sql(`select cost_micros, coalesce(duration_ms,0), (stopped_at is not null) from cloud_sandbox_sessions where project_id='${projectId}' order by started_at`);

  return rows
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [cost, duration, stopped] = line.split(FIELD);

      return { costMicros: Number(cost), durationMs: Number(duration) || null, stopped: stopped === 't' };
    });
}
