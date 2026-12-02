import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';
import { HandoffCheck, openHandoff, type HandoffVerdict } from '$lib/server/cli-handoff';

enum Http {
  Ok = 200,
  BadRequest = 400,
  Forbidden = 403,
  Gone = 410,
  ServerError = 500
}

const MS_PER_SECOND = 1000;

const STATUS_OF: Record<Exclude<HandoffCheck, HandoffCheck.Valid>, Http> = {
  [HandoffCheck.Malformed]: Http.BadRequest,
  [HandoffCheck.Expired]: Http.Gone,
  [HandoffCheck.WrongVerifier]: Http.Forbidden
};

const fail = (error: string, status: Http) => json({ error }, { status });

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

export const POST: RequestHandler = async ({ request }) => {
  const secret = env.RELAY_SIGNING_SECRET;
  if (!secret) {
    return fail('not_configured', Http.ServerError);
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const code = textOf(body?.code);
  const verifier = textOf(body?.verifier);
  if (!code || !verifier) {
    return fail(HandoffCheck.Malformed, Http.BadRequest);
  }

  const verdict: HandoffVerdict = await openHandoff({ code, verifier, secret, now: Math.floor(Date.now() / MS_PER_SECOND) });
  if (verdict.check !== HandoffCheck.Valid) {
    return fail(verdict.check, STATUS_OF[verdict.check]);
  }

  return json({ ...verdict.session, state: verdict.state }, { status: Http.Ok });
};
