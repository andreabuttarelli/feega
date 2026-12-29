import { describe, expect, it } from 'vitest';
import type { Api } from '../transport/relay';
import { Asleep, cloudTarget } from './enter';

const api = (status: unknown, ticket: { status: number; body: unknown }, calls: string[] = []): Api => ({
  base: 'https://oh.test',
  token: 't',
  send: async (url, init) => {
    calls.push(`${init.method} ${url.replace(/^https:\/\/[^/]+/, '')}`);
    if (url.includes('/status')) {
      return { ok: true, status: 200, headers: new Headers(), json: async () => status };
    }

    if (url.includes('/mobile/chat')) {
      return { ok: ticket.status < 300, status: ticket.status, headers: new Headers(), json: async () => ticket.body };
    }

    return { ok: true, status: 302, headers: new Headers({ 'set-cookie': 'v=1; Path=/' }), json: async () => ({}) };
  }
});

const TICKET = { status: 200, body: { url: 'https://abc.live.test/__auth?token=x' } };

describe('entering a Cloud project chat', () => {
  it('reaches a running project with a ticket, and waits for acks', async () => {
    const target = await cloudTarget(api({ state: 'running', sid: 'abc' }, TICKET), 'p1');

    expect(target).toMatchObject({ url: 'wss://abc.live.test/feega-host', headers: { cookie: 'v=1' }, acks: true });
  });

  it('starts nothing for a project that is off', async () => {
    const calls: string[] = [];

    await expect(cloudTarget(api({ state: 'stopped', sid: null }, TICKET, calls), 'p1')).rejects.toBeInstanceOf(Asleep);
    expect(calls).toEqual(['GET /api/cloud/sandbox/status?project=p1']);
  });

  it('says why a ticket was refused', async () => {
    const refused = { status: 403, body: { error: 'You can read this project but not write in it.' } };

    await expect(cloudTarget(api({ state: 'running', sid: 'abc' }, refused), 'p1')).rejects.toThrow('You can read this project but not write in it.');
  });
});
