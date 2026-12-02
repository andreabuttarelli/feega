import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({}) as Record<string, string | undefined>);
vi.mock('$env/dynamic/private', () => ({ env }));

import { sealHandoff } from '$lib/server/cli-handoff';
import { POST } from './+server';

const SECRET = 'relay-secret';
const VERIFIER = 'cli-verifier';
const STATE = `app.s1.${createHash('sha256').update(VERIFIER).digest('base64url')}`;
const SESSION = { access_token: 'access-secret', refresh_token: 'refresh-secret', expires_at: 99 };
const now = () => Math.floor(Date.now() / 1000);

const post = (body: unknown) =>
  POST({ request: new Request('https://oh.feega.app/api/v1/cli/exchange', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) } as never);

beforeEach(() => {
  env.RELAY_SIGNING_SECRET = SECRET;
});

describe('POST /api/v1/cli/exchange', () => {
  it('trades a code and its verifier for the session and the state', async () => {
    const code = await sealHandoff({ session: SESSION, state: STATE, secret: SECRET, now: now() });

    const response = await post({ code, verifier: VERIFIER });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ...SESSION, state: STATE });
  });

  it('answers 403 to the wrong verifier and gives no token', async () => {
    const code = await sealHandoff({ session: SESSION, state: STATE, secret: SECRET, now: now() });

    const response = await post({ code, verifier: 'guess' });

    expect(response.status).toBe(403);
    expect(JSON.stringify(await response.json())).not.toContain(SESSION.refresh_token);
  });

  it('answers 410 to an expired code', async () => {
    const code = await sealHandoff({ session: SESSION, state: STATE, secret: SECRET, now: now() - 3600 });

    expect((await post({ code, verifier: VERIFIER })).status).toBe(410);
  });

  it('answers 400 to garbage and to a missing body', async () => {
    expect((await post({ code: 'nonsense', verifier: VERIFIER })).status).toBe(400);
    expect((await post({})).status).toBe(400);
  });

  it('answers 500 when the server has no secret', async () => {
    delete env.RELAY_SIGNING_SECRET;

    expect((await post({ code: 'x', verifier: VERIFIER })).status).toBe(500);
  });
});
