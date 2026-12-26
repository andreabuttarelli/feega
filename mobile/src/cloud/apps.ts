import type { Api } from '../transport/relay';
import { call } from './open';

export const ASK_LIMIT_MS = 3000;
const APPS_PATH = '/api/cloud/sandbox/apps';
const OK = 200;

export type PhoneApp = { app: string; name: string; framework: string };

export enum Decision {
  Open = 'open',
  Ask = 'ask'
}

export type Decided = { kind: Decision.Open } | { kind: Decision.Ask; apps: PhoneApp[]; last: string | null };

const isApp = (value: unknown): value is PhoneApp => {
  const one = value as Partial<PhoneApp> | null;

  return typeof one?.app === 'string' && typeof one.name === 'string' && typeof one.framework === 'string';
};

async function appsOf(api: Api, projectId: string): Promise<PhoneApp[]> {
  const reply = await call(api, 'GET', `${APPS_PATH}?project=${encodeURIComponent(projectId)}`, undefined, ASK_LIMIT_MS);
  const listed = reply?.status === OK ? reply.body.apps : null;

  return Array.isArray(listed) ? listed.filter(isApp) : [];
}

export async function decide(api: Api, projectId: string, last: string | null): Promise<Decided> {
  const apps = await appsOf(api, projectId);
  if (apps.length < 2) {
    return { kind: Decision.Open };
  }

  const remembered = apps.find((one) => one.app === last);

  return { kind: Decision.Ask, apps: remembered ? [remembered, ...apps.filter((one) => one !== remembered)] : apps, last: remembered ? remembered.app : null };
}
