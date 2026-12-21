import { json } from '@sveltejs/kit';
import { compose, parseEvents, type PushEvent, type PushMessage, type PushSettings } from '../../../../packages/share-protocol/src/push';
import { Http, reject } from '../cloud/access';
import type { HostRow } from '../cloud/host-registry';

export const PUSH_LIMIT_PER_HOUR = 60;

const HOUR_MS = 60 * 60 * 1000;

export enum PushOutcome {
  Sent = 'sent',
  NoDevices = 'no_devices',
  Muted = 'muted',
  Viewing = 'viewing',
  Limited = 'limited'
}

export class PushUnavailable extends Error {}

export type Device = { id: string; orgId: string; userId: string; token: string; platform: string; settings: PushSettings; viewingChat: string | null; viewingUntil: number | null };

export type SendRow = { orgId: string; userId: string; deviceId: string; ticketId: string | null; kind: string; sentAt: number };

export type Ticket = { id: string | null; gone: boolean };

export type ExpoMessage = { to: string; title: string; body: string; channelId: string; data: PushMessage['data']; sound: 'default'; priority: 'high' };

export interface PushStore {
  devicesOf(userId: string): Promise<Device[]>;
  sentSince(userId: string, sinceMs: number): Promise<number>;
  record(rows: SendRow[]): Promise<void>;
  remove(deviceIds: string[]): Promise<void>;
}

export interface ExpoPort {
  send(messages: ExpoMessage[]): Promise<Ticket[]>;
}

export type PushDeps = { store: PushStore; expo: ExpoPort; authenticate: (id: string, proof: string) => Promise<HostRow | Response>; now: () => number };

type Plan = { device: Device; message: PushMessage | null; viewed: boolean };

const isWatching = (device: Device, event: PushEvent, at: number): boolean => Boolean(event.chat) && event.chat === device.viewingChat && (device.viewingUntil ?? 0) > at;

function planFor(device: Device, events: PushEvent[], at: number): Plan {
  const unseen = events.filter((event) => !isWatching(device, event, at));

  return { device, message: compose(unseen, device.settings), viewed: unseen.length < events.length };
}

const outcomeOf = (value: PushOutcome, extra: object = {}, status: Http = Http.Ok): Response => json({ outcome: value, ...extra }, { status });

const toMessage = ({ device, message }: Plan & { message: PushMessage }): ExpoMessage => ({ to: device.token, title: message.title, body: message.body, channelId: message.channelId, data: message.data, sound: 'default', priority: 'high' });

export async function pushToOwner({ store, expo, authenticate, now }: PushDeps, hostId: string, proof: string, raw: unknown): Promise<Response> {
  const host = await authenticate(hostId, proof);
  if (host instanceof Response) {
    return host;
  }

  const events = parseEvents(raw);
  if (!events) {
    return reject('invalid_events', Http.BadRequest);
  }

  const owner = host.owner_user_id;
  const at = now();
  let devices: Device[];
  try {
    devices = await store.devicesOf(owner);
  } catch (error) {
    if (error instanceof PushUnavailable) {
      return reject('push_unavailable', Http.Unavailable);
    }
    throw error;
  }
  if (devices.length === 0) {
    return outcomeOf(PushOutcome.NoDevices);
  }
  if ((await store.sentSince(owner, at - HOUR_MS)) >= PUSH_LIMIT_PER_HOUR) {
    return outcomeOf(PushOutcome.Limited, {}, Http.TooManyRequests);
  }

  const plans = devices.map((device) => planFor(device, events, at));
  const deliverable = plans.filter((plan): plan is Plan & { message: PushMessage } => plan.message !== null);
  if (deliverable.length === 0) {
    return outcomeOf(plans.some((plan) => plan.viewed) ? PushOutcome.Viewing : PushOutcome.Muted);
  }

  const tickets = await expo.send(deliverable.map(toMessage));
  const gone = deliverable.filter((_, index) => tickets[index]?.gone).map((plan) => plan.device.id);
  await store.record(deliverable.map((plan, index) => ({ orgId: host.org_id, userId: owner, deviceId: plan.device.id, ticketId: tickets[index]?.id ?? null, kind: plan.message.data.kind, sentAt: at })));
  if (gone.length > 0) {
    await store.remove(gone);
  }

  return outcomeOf(PushOutcome.Sent, { devices: deliverable.length - gone.length });
}
