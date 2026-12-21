import { json } from '@sveltejs/kit';
import { Format, Verdict, checkHook, secretFor } from './hook-signature';

export enum Queued {
  Queued = 'queued',
  Replayed = 'replayed'
}

export type HookRow = { hookId: string; hostId: string; orgId: string; routineId: string };

export type NewEvent = HookRow & { kind: 'webhook' | 'github'; event: string | null; action: string | null; payload: unknown; dedupe: string };

export type HookStore = {
  hookOf: (hookId: string) => Promise<HookRow | null>;
  queue: (event: NewEvent) => Promise<Queued>;
};

export type HookDeps = { store: HookStore; key: string | undefined; now: () => number };

enum Http {
  Accepted = 202,
  BadRequest = 400,
  Unauthorized = 401,
  Conflict = 409,
  TooLarge = 413,
  Unavailable = 503
}

export const MAX_BODY_CHARS = 256 * 1024;

const refuse = (error: string, status: Http): Response => json({ error }, { status });

const INVALID = (): Response => refuse('invalid_signature', Http.Unauthorized);

const KINDS: Record<Format, NewEvent['kind']> = { [Format.Feega]: 'webhook', [Format.Github]: 'github' };

const actionOf = (payload: unknown): string | null => {
  const action = (payload as { action?: unknown } | null)?.action;

  return typeof action === 'string' ? action : null;
};

export async function handleHook(request: Request, hookId: string, { store, key, now }: HookDeps): Promise<Response> {
  if (!key) {
    return refuse('hooks_not_configured', Http.Unavailable);
  }

  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_CHARS) {
    return refuse('payload_too_large', Http.TooLarge);
  }

  const body = await request.text();
  if (body.length > MAX_BODY_CHARS) {
    return refuse('payload_too_large', Http.TooLarge);
  }

  const hook = await store.hookOf(hookId);
  if (!hook) {
    return INVALID();
  }

  const checked = await checkHook({ secret: secretFor(key, hook.hookId), headers: request.headers, body, now: now() });
  if (checked.verdict === Verdict.Stale) {
    return refuse('stale_timestamp', Http.Unauthorized);
  }
  if (checked.verdict !== Verdict.Accepted) {
    return INVALID();
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return refuse('invalid_json', Http.BadRequest);
  }

  const queued = await store.queue({ ...hook, kind: KINDS[checked.format], event: checked.event ?? null, action: actionOf(payload), payload, dedupe: checked.dedupe });

  return queued === Queued.Queued ? json({ queued: true }, { status: Http.Accepted }) : refuse('replayed', Http.Conflict);
}
