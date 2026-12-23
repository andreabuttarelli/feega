import { describe, expect, it, vi } from 'vitest';

const handled = vi.hoisted(() => [] as Array<{ route: string; userId: string; sessionToken: string }>);

vi.mock('$lib/server/api/bearer-page', async (importActual) => ({
  ...(await importActual<typeof import('$lib/server/api/bearer-page')>()),
  bearerOf: async (request: Request) => (request.headers.get('authorization') === 'Bearer phone-token' ? { token: 'phone-token', db: {}, user: { id: 'phone-user' } } : Response.json({ error: 'invalid_token' }, { status: 401 }))
}));
vi.mock('$lib/server/repos/orgs', () => ({ listMemberships: async () => [{ org: { id: 'org-1' }, role: 'developer' }] }));
vi.mock('$lib/server/cloud-sandbox/edit-gate', async (importActual) => ({ ...(await importActual<typeof import('$lib/server/cloud-sandbox/edit-gate')>()), refusalOf: async () => null }));
vi.mock('$lib/server/cloud-vm/config', () => ({ cloudSecret: () => 'secret', githubApp: () => null, realtimeOf: () => ({ url: '', key: '' }), roomJwtSecret: () => undefined }));
vi.mock('$lib/server/cloud-sandbox/handlers', () => {
  const answer = (route: string) => async (call: { userId: string; sessionToken: string }) => (handled.push({ route, userId: call.userId, sessionToken: call.sessionToken }), Response.json({ ok: true }));

  return { openHandler: answer('open'), statusHandler: answer('status'), stopHandler: answer('stop') };
});

import { POST as open } from './open/+server';
import { GET as status } from './status/+server';
import { POST as stop } from './stop/+server';

const call = (route: typeof open, method: string, headers: Record<string, string>) => {
  const url = 'https://oh.feega.app/api/cloud/sandbox/x';
  const event = { url: new URL(url), request: new Request(url, { method, headers, ...(method === 'POST' ? { body: '{}' } : {}) }), locals: { safeGetSession: async () => ({ user: null, session: null }), db: async () => ({}) }, cookies: { get: () => undefined } };

  return route(event as never);
};

describe('the open, status and stop routes for the phone', () => {
  it.each([
    ['open', open, 'POST'],
    ['status', status, 'GET'],
    ['stop', stop, 'POST']
  ])('%s serves a valid bearer with no cookie', async (name, route, method) => {
    const response = await call(route as typeof open, method, { authorization: 'Bearer phone-token' });

    expect(response.status).toBe(200);
    expect(handled.at(-1)).toEqual({ route: name, userId: 'phone-user', sessionToken: 'phone-token' });
  });

  it.each([
    ['open', open, 'POST'],
    ['status', status, 'GET'],
    ['stop', stop, 'POST']
  ])('%s answers 401 to no credentials and to a bad bearer', async (_name, route, method) => {
    expect((await call(route as typeof open, method, {})).status).toBe(401);
    expect((await call(route as typeof open, method, { authorization: 'Bearer forged' })).status).toBe(401);
  });
});
