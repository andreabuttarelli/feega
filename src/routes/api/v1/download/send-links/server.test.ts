import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ sent: [] as { to: string; html: string; text?: string }[], subscribed: [] as string[], requests: [] as { email: string; ipHash: string }[] }));

vi.mock('$lib/server/email', async (original) => ({
  ...(await original<typeof import('$lib/server/email')>()),
  sendEmail: async (mail: { to: string; html: string; text?: string }) => void state.sent.push(mail)
}));

vi.mock('$lib/server/updates/subscribers-db', () => ({
  dbSubscribe: async (email: string) => void state.subscribed.push(email)
}));

vi.mock('$lib/server/download/requests-db', () => ({
  dbRecentRequests: async (email: string, ipHash: string) => ({
    byEmail: state.requests.filter((row) => row.email === email).length,
    byIp: state.requests.filter((row) => row.ipHash === ipHash).length
  }),
  dbRecordRequest: async (email: string, ipHash: string) => void state.requests.push({ email, ipHash })
}));

import { OPTIONS, POST } from './+server';

const URL_ = 'https://oh.feega.app/api/v1/download/send-links';
const LANDING = 'https://www.feega.app';

const post = (body: unknown, ip = '1.2.3.4') =>
  POST({ request: new Request(URL_, { method: 'POST', headers: { origin: LANDING }, body: JSON.stringify(body) }), getClientAddress: () => ip } as Parameters<typeof POST>[0]);

describe('POST /api/v1/download/send-links', () => {
  beforeEach(() => {
    state.sent = [];
    state.subscribed = [];
    state.requests = [];
  });

  it('emails the download links once, with CORS for the landing', async () => {
    const res = await post({ email: ' Dev@Example.com ', updates: false });

    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(LANDING);
    expect(state.sent).toHaveLength(1);
    expect(state.sent[0].to).toBe('dev@example.com');
    expect(state.sent[0].html).toContain('https://www.feega.app/download');
    expect(state.sent[0].text).toContain('npx feega');
    expect(state.sent[0].text).toContain('marketplace.visualstudio.com');
    expect(state.subscribed).toEqual([]);
  });

  it('subscribes to updates only when asked', async () => {
    await post({ email: 'dev@example.com', updates: true });

    expect(state.subscribed).toEqual(['dev@example.com']);
  });

  it('never stores the raw ip', async () => {
    await post({ email: 'dev@example.com', updates: false }, '9.9.9.9');

    expect(state.requests[0].ipHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(state.requests)).not.toContain('9.9.9.9');
  });

  it('sends one email per address a day and still answers 204', async () => {
    await post({ email: 'dev@example.com', updates: false }, '1.1.1.1');
    const res = await post({ email: 'dev@example.com', updates: false }, '2.2.2.2');

    expect(res.status).toBe(204);
    expect(state.sent).toHaveLength(1);
  });

  it('sends at most five emails per ip a day', async () => {
    for (const n of [1, 2, 3, 4, 5, 6]) {
      await post({ email: `dev${n}@example.com`, updates: false });
    }

    expect(state.sent).toHaveLength(5);
  });

  it('refuses something that is not an email', async () => {
    const res = await post({ email: 'nope', updates: false });

    expect(res.status).toBe(400);
    expect(state.sent).toEqual([]);
  });

  it('answers the landing preflight', async () => {
    const res = await OPTIONS({ request: new Request(URL_, { method: 'OPTIONS', headers: { origin: LANDING } }) } as Parameters<typeof OPTIONS>[0]);

    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(LANDING);
  });

  it('gives no CORS to other origins', async () => {
    const res = await OPTIONS({ request: new Request(URL_, { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }) } as Parameters<typeof OPTIONS>[0]);

    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });
});
