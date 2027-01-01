import { describe, expect, it } from 'vitest';
import type { Api } from '../transport/relay';
import {
  KeptStatus,
  deleteKept,
  getKept,
  isKeptChat,
  keptChatId,
  keptUuidOf,
  listKept,
  markKeptMoved,
  newKeptUuid,
  putKept,
  replyMidOf
} from './kept-chats';

const UUID = '11111111-2222-4333-8444-555555555555';
const PROJECT = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Call = { url: string; init: RequestInit };

function fakeApi(reply: { status: number; body: Record<string, unknown> } | Error) {
  const calls: Call[] = [];
  const api: Api = {
    base: 'https://oh.feega.app',
    token: 'tok',
    send: async (url, init) => {
      calls.push({ url, init: init ?? {} });
      if (reply instanceof Error) {
        throw reply;
      }

      return new Response(JSON.stringify(reply.body), {
        status: reply.status,
        headers: { 'content-type': 'application/json' }
      });
    }
  };

  return { api, calls };
}

describe('kept chat identifiers', () => {
  it('builds and parses kept chat ids', () => {
    const id = keptChatId(PROJECT, UUID);

    expect(id).toBe(`cloud-${PROJECT}|kept-${UUID}`);
    expect(isKeptChat(id)).toBe(true);
    expect(keptUuidOf(id)).toBe(UUID);
    expect(keptUuidOf(`cloud-${PROJECT}|machine-1`)).toBeNull();
    expect(isKeptChat(`cloud-${PROJECT}|machine-1`)).toBe(false);
    expect(keptUuidOf('local|kept-abc')).toBeNull();
  });

  it('creates valid v4 uuids', () => {
    const first = newKeptUuid();
    const second = newKeptUuid();

    expect(UUID_RE.test(first)).toBe(true);
    expect(UUID_RE.test(second)).toBe(true);
    expect(first).not.toBe(second);
  });

  it('derives deterministic reply mids', () => {
    expect(replyMidOf('m1')).toBe('m1:a');
    expect(replyMidOf('m1')).toBe(replyMidOf('m1'));
  });
});

describe('kept chats client', () => {
  it('lists kept chats for a project', async () => {
    const row = {
      id: UUID,
      title: 'Hello',
      agentName: 'feega',
      machineChat: null,
      createdBy: 'u1',
      updatedAt: '2026-01-01T00:00:00Z',
      pending: 1
    };
    const { api, calls } = fakeApi({ status: 200, body: { chats: [row] } });

    const reply = await listKept(api, PROJECT);

    expect(reply).toEqual({ status: KeptStatus.Ok, data: [row] });
    expect(calls[0].url).toBe(`https://oh.feega.app/api/v1/cloud-chats?project=${PROJECT}`);
    expect(calls[0].init.method).toBe('GET');
  });

  it('reports not offered on 404 with not_offered error', async () => {
    const { api } = fakeApi({ status: 404, body: { error: 'not_offered' } });

    expect(await listKept(api, PROJECT)).toEqual({ status: KeptStatus.NotOffered });
    expect(await getKept(api, UUID)).toEqual({ status: KeptStatus.NotOffered });
    expect(await putKept(api, UUID, { project: PROJECT, turns: [{ mid: 'm1', role: 'user', text: 'hi' }] })).toEqual({ status: KeptStatus.NotOffered });
    expect(await markKeptMoved(api, UUID, 'mc1', ['m1'])).toEqual({ status: KeptStatus.NotOffered });
    expect(await deleteKept(api, UUID)).toEqual({ status: KeptStatus.NotOffered });
  });

  it('reports not found on 404 without not_offered error', async () => {
    const { api } = fakeApi({ status: 404, body: { error: 'not_found' } });

    expect(await getKept(api, UUID)).toEqual({ status: KeptStatus.NotFound });
  });

  it('reports failed on network or server errors', async () => {
    const down = fakeApi(new Error('offline'));
    const boom = fakeApi({ status: 500, body: { error: 'unreadable' } });

    expect(await listKept(down.api, PROJECT)).toEqual({ status: KeptStatus.Failed });
    expect(await putKept(boom.api, UUID, { project: PROJECT, turns: [{ mid: 'm1', role: 'user', text: 'hi' }] })).toEqual({ status: KeptStatus.Failed });
  });

  it('saves turns with PUT', async () => {
    const { api, calls } = fakeApi({ status: 200, body: { id: UUID, updatedAt: '2026-01-01T00:00:00Z' } });

    const reply = await putKept(api, UUID, {
      project: PROJECT,
      agentName: 'feega',
      machineChat: 'cloud-p|c1',
      turns: [{ mid: 'm1', role: 'user', text: 'hi' }]
    });

    expect(reply).toEqual({ status: KeptStatus.Ok, data: { id: UUID, updatedAt: '2026-01-01T00:00:00Z' } });
    expect(calls[0].url).toBe(`https://oh.feega.app/api/v1/cloud-chats/${UUID}`);
    expect(calls[0].init.method).toBe('PUT');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      project: PROJECT,
      agentName: 'feega',
      machineChat: 'cloud-p|c1',
      turns: [{ mid: 'm1', role: 'user', text: 'hi' }]
    });
  });

  it('marks turns moved with POST', async () => {
    const { api, calls } = fakeApi({ status: 200, body: { ok: true } });

    const reply = await markKeptMoved(api, UUID, 'cloud-p|c1', ['m1', 'm1:a']);

    expect(reply).toEqual({ status: KeptStatus.Ok, data: { ok: true } });
    expect(calls[0].url).toBe(`https://oh.feega.app/api/v1/cloud-chats/${UUID}/moved`);
    expect(calls[0].init.method).toBe('POST');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ machineChat: 'cloud-p|c1', mids: ['m1', 'm1:a'] });
  });

  it('gets chat detail and turns', async () => {
    const detail = {
      chat: {
        id: UUID,
        projectId: PROJECT,
        agentName: 'feega',
        machineChat: null,
        createdBy: 'u1',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z'
      },
      turns: [{ mid: 'm1', role: 'user', text: 'hi', authorId: 'u1', createdAt: '2026-01-01T00:00:00Z', moved: false }]
    };
    const { api } = fakeApi({ status: 200, body: detail });

    expect(await getKept(api, UUID)).toEqual({ status: KeptStatus.Ok, data: detail });
  });
});
