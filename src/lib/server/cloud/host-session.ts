import type { SupabaseClient } from '@supabase/supabase-js';
import { dbStore } from '$lib/server/mobile/db-store';
import { issueCode } from '$lib/server/mobile/session-code';
import { EditorGate, editorGateOf } from './editor-gate';
import { attachTo } from './host-attach';
import type { HostRow } from './host-registry';
import { visitorOrigin } from './hosts';
import { relayKey } from './relay-key';
import type { VisitorRole } from './sessions';

export enum HostLinkFailure {
  EditorNotAllowed = 'editor_not_allowed',
  Offline = 'host_offline',
  DeviceRefused = 'device_refused',
  Unavailable = 'unavailable'
}

export type HostLink = { ok: true; url: string; editorOrigin: string } | { ok: false; failure: HostLinkFailure };

type Input = { host: HostRow; userId: string; orgId: string; role: VisitorRole; origin: string; project?: string; device?: string; now?: Date };

const ENTER_PATH = '/mobile/enter';
const FRAGMENT_MARK = '#';
const PROJECT_PARAM = 'project';

export async function openHostLink(db: SupabaseClient, { host, userId, orgId, role, origin, project, device, now = new Date() }: Input): Promise<HostLink> {
  const secret = relayKey();
  if (!secret) {
    return { ok: false, failure: HostLinkFailure.Unavailable };
  }

  const gate = await editorGateOf({ sid: host.id, origin: visitorOrigin(host.id), secret, userId, orgId, now, fetch, device });
  if (gate === EditorGate.Refused) {
    return { ok: false, failure: HostLinkFailure.DeviceRefused };
  }
  if (gate === EditorGate.NotYet) {
    return { ok: false, failure: HostLinkFailure.EditorNotAllowed };
  }
  if (gate === EditorGate.Offline) {
    return { ok: false, failure: HostLinkFailure.Offline };
  }
  if (gate !== EditorGate.Open) {
    return { ok: false, failure: HostLinkFailure.Unavailable };
  }

  const attached = await attachTo(db, host, userId, role, device);
  if (!attached) {
    return { ok: false, failure: HostLinkFailure.Unavailable };
  }

  const [target, ...key] = attached.url.split(FRAGMENT_MARK);
  const opened = project ? new URL(target) : null;
  if (opened) {
    opened.searchParams.set('next', `/?${PROJECT_PARAM}=${encodeURIComponent(project)}`);
  }
  const destination = opened?.toString() ?? target;
  const code = await issueCode(dbStore(db), { userId, orgId, target: destination, nowMs: now.getTime() }).catch(() => null);
  if (!code) {
    return { ok: false, failure: HostLinkFailure.Unavailable };
  }

  const enter = new URL(ENTER_PATH, origin);
  enter.searchParams.set('code', code);
  if (project) {
    enter.searchParams.set(PROJECT_PARAM, project);
  }
  const fragment = key.length ? `${FRAGMENT_MARK}${key.join(FRAGMENT_MARK)}` : '';

  return { ok: true, url: `${enter}${fragment}`, editorOrigin: new URL(target).origin };
}
