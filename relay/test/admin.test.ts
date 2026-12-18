import { runInDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { CloseCode } from '../../packages/share-protocol/src/close';
import { AdminOp, ADMIN_PATH, type AdminCommand } from '../../packages/share-protocol/src/admin';
import { FrameType, jsonOf } from '../../packages/share-protocol/src/frame';
import { Audience } from '../../packages/share-protocol/src/token';
import { connectHost, connectVisitor, freshSid, sessionStub, tokenFor, visit, type Peer } from './harness';

const adminUrl = `http://127.0.0.1:8787${ADMIN_PATH}`;

const adminToken = (sid: string) => tokenFor(sid, { role: 'host', aud: Audience.Admin });

async function command(sid: string, body: AdminCommand, token: string | null = null, method = 'POST') {
  const bearer = token ?? (await adminToken(sid));

  return exports.default.fetch(adminUrl, { method, headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body) : undefined });
}

const roles = async (host: Peer) => jsonOf<{ visitors: { userId: string; role: string }[] }>(await host.next((f) => f.type === FrameType.Presence))!.visitors;

describe('admin commands from the web app', () => {
  it('removes a member live: their sockets close and they cannot come back', async () => {
    const sid = freshSid();
    await connectHost(sid);
    const bo = await connectVisitor(sid, '/feega-host', { sub: 'bo', name: 'Bo', role: 'editor' });
    const ada = await connectVisitor(sid, '/feega-host', { sub: 'ada', name: 'Ada', role: 'editor' });

    expect((await command(sid, { op: AdminOp.Kick, userId: 'bo' })).status).toBe(200);

    await expect.poll(() => bo.closes.map((c) => c.code)).toEqual([CloseCode.Kicked]);
    expect(ada.closes).toEqual([]);
    await expect(connectVisitor(sid, '/feega-host', { sub: 'bo', role: 'editor' })).rejects.toThrow(/403/);
    expect((await visit(sid, '/', { sub: 'bo' })).status).toBe(403);
  });

  it('lets a restored member back in', async () => {
    const sid = freshSid();
    await connectHost(sid);
    await command(sid, { op: AdminOp.Kick, userId: 'bo' });

    expect((await command(sid, { op: AdminOp.Restore, userId: 'bo' })).status).toBe(200);

    await expect(connectVisitor(sid, '/feega-host', { sub: 'bo', role: 'editor' })).resolves.toBeDefined();
  });

  it('changes a role live and tells the host', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    await connectVisitor(sid, '/feega-host', { sub: 'bo', name: 'Bo', role: 'editor' });

    expect((await command(sid, { op: AdminOp.Role, userId: 'bo', role: 'viewer' })).status).toBe(200);

    let seen = await roles(host);
    while (seen.find((visitor) => visitor.userId === 'bo')?.role !== 'viewer') {
      seen = await roles(host);
    }
    expect(seen.find((visitor) => visitor.userId === 'bo')?.role).toBe('viewer');
  });

  it('revokes the host: every client and the host close, and nobody reconnects', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    const bo = await connectVisitor(sid, '/feega-host', { sub: 'bo', role: 'editor' });

    expect((await command(sid, { op: AdminOp.Revoke })).status).toBe(200);

    await expect.poll(() => bo.closes.map((c) => c.code)).toEqual([CloseCode.Closed]);
    await expect.poll(() => host.closes.map((c) => c.code)).toEqual([CloseCode.Closed]);
    await expect(connectHost(sid)).rejects.toThrow(/410/);
  });

  it('refuses anyone without an admin token for that host', async () => {
    const sid = freshSid();
    await connectHost(sid);
    const body = { op: AdminOp.Kick, userId: 'bo' } as const;

    expect((await exports.default.fetch(adminUrl, { method: 'POST', body: JSON.stringify(body) })).status).toBe(401);
    expect((await command(sid, body, await tokenFor(sid, { role: 'host' }))).status).toBe(403);
    expect((await command(sid, body, await tokenFor(sid, { role: 'viewer', aud: Audience.Visitor }))).status).toBe(403);
    expect((await command(sid, body, null, 'GET')).status).toBe(405);
    await expect(connectVisitor(sid, '/feega-host', { sub: 'bo', role: 'editor' })).resolves.toBeDefined();
  });

  it('refuses a command it does not know', async () => {
    const sid = freshSid();
    await connectHost(sid);

    expect((await command(sid, { op: 'sudo' } as never)).status).toBe(400);
    expect((await command(sid, { op: AdminOp.Role, userId: 'bo', role: 'owner' } as never)).status).toBe(400);
  });
});

describe('a host that never ends', () => {
  const alarm = (sid: string) => runInDurableObject(sessionStub(sid), async (_instance, state) => state.storage.getAlarm());

  async function leaves(host: Peer, visitor: Peer) {
    visitor.socket.close(1000, 'bye');
    let seen = await roles(host);
    while (seen.length > 0) {
      seen = await roles(host);
    }
  }

  it('sets no expiry and no idle close for a permanent host token', async () => {
    const sid = freshSid();
    const host = await connectHost(sid, { perm: true });
    await leaves(host, await connectVisitor(sid));

    expect(await alarm(sid)).toBeNull();
  });

  it('still closes a plain share session when nobody is left', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    await leaves(host, await connectVisitor(sid));

    expect(await alarm(sid)).not.toBeNull();
  });
});
