import { json } from '@sveltejs/kit';
import { withoutText } from '../../../../inspect/src/host/events/app-event';
import { ID_HEADER, Verdict, checkComposio } from './composio-signature';
import { Queued, type AppStore, type HeldTrigger } from './store';

export const MAX_BODY_CHARS = 256 * 1024;

export const TRIGGER_MESSAGE = 'composio.trigger.message';

enum Http {
  Accepted = 202,
  BadRequest = 400,
  Unauthorized = 401,
  TooLarge = 413,
  Unavailable = 503
}

export type Heard = { held: HeldTrigger; hosted: string[]; payload: unknown; dedupe: string; at: number };

export type EventDeps = { store: AppStore; secret: string | undefined; now: () => number; heard?: (event: Heard) => Promise<unknown> };

type Envelope = { type?: unknown; metadata?: { trigger_id?: unknown; trigger_slug?: unknown; connected_account_id?: unknown; user_id?: unknown }; data?: unknown };

const refuse = (error: string, status: Http): Response => json({ error }, { status });

const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

export async function handleAppEvent(request: Request, { store, secret, now, heard }: EventDeps): Promise<Response> {
  if (!secret) {
    return refuse('app_events_not_configured', Http.Unavailable);
  }
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_CHARS) {
    return refuse('payload_too_large', Http.TooLarge);
  }

  const body = await request.text();
  if (body.length > MAX_BODY_CHARS) {
    return refuse('payload_too_large', Http.TooLarge);
  }
  if (checkComposio({ secret, headers: request.headers, body, now: now() }) !== Verdict.Accepted) {
    return refuse('invalid_signature', Http.Unauthorized);
  }

  let envelope: Envelope;
  try {
    envelope = JSON.parse(body) as Envelope;
  } catch {
    return refuse('invalid_json', Http.BadRequest);
  }

  const triggerId = text(envelope.metadata?.trigger_id);
  const held = envelope.type === TRIGGER_MESSAGE && triggerId ? await store.triggerById(triggerId) : null;
  const theirs = held && text(envelope.metadata?.connected_account_id) === held.connectedAccountId && text(envelope.metadata?.trigger_slug) === held.slug && [null, held.orgId].includes(text(envelope.metadata?.user_id));
  if (!held || !theirs) {
    return json({ ignored: true }, { status: Http.Accepted });
  }

  const dedupe = request.headers.get(ID_HEADER) as string;
  const payload = withoutText(envelope.data ?? {});
  const subscribers = await store.subscribers(held);
  await heard?.({ held, hosted: subscribers.map((one) => one.routineId), payload, dedupe, at: now() });
  const results: Queued[] = [];
  for (const subscriber of subscribers) {
    results.push(await store.queue({ orgId: held.orgId, hookId: subscriber.hookId, hostId: subscriber.hostId, routineId: subscriber.routineId, slug: held.slug, toolkit: held.toolkit, payload, dedupe, receivedAt: new Date(now()).toISOString() }));
  }

  return json({ queued: results.filter((one) => one === Queued.Queued).length, replayed: results.filter((one) => one === Queued.Replayed).length }, { status: Http.Accepted });
}
