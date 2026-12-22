import { describe, expect, it, vi } from 'vitest';
import type { HostRow } from '../cloud/host-registry';
import { reject, Http } from '../cloud/access';
import type { BotApi } from './bot-api';
import { notifyUser, NOTIFY_LIMIT_PER_HOUR, NOTIFY_MAX_CHARS, type SendRow, type NotifyStore } from './agent-notify';
import { callbackData, Intent } from './router';

const NOW = Date.parse('2026-12-20T12:00:00Z');
const OWNER = 'user-a';
const HOST: HostRow = { id: 'h1', org_id: 'org-a', owner_user_id: OWNER, name: 'mac', kind: 'own', platform: null, version: null, shared: false, revoked_at: null, last_seen_at: null };

type Links = Record<string, number>;

function fixture(links: Links = { 'org-a:user-a': 77 }, host: HostRow | Response = HOST) {
  const sent: SendRow[] = [];
  const api: BotApi = { send: vi.fn().mockResolvedValue(1), edit: vi.fn(), answer: vi.fn() };
  const store: NotifyStore = {
    linkOf: async (orgId, userId) => (links[`${orgId}:${userId}`] ? { chatId: links[`${orgId}:${userId}`] } : null),
    sentSince: async (hostId, project, agent, since) => sent.filter((row) => row.hostId === hostId && row.project === project && row.agent === agent && row.sentAt >= since).length,
    record: async (row) => void sent.push(row)
  };
  const deps = { api, store, authenticate: async () => host, now: () => NOW };
  const send = (body: unknown) => notifyUser(deps, HOST.id, 'proof', body);
  const text = () => (api.send as ReturnType<typeof vi.fn>).mock.calls[0][1];

  return { api, sent, send, text };
}

const BODY = { text: 'build is green', agent: 'Growth', project: 'my-app', chat: 'chat-1' };

describe('notifyUser', () => {
  it('sends the text to the chat linked to the host owner, labelled with agent and project', async () => {
    const { api, send } = fixture();

    const response = await send(BODY);

    expect(response.status).toBe(Http.Ok);
    expect(await response.json()).toEqual({ outcome: 'sent' });
    expect(api.send).toHaveBeenCalledWith(77, '[Growth · my-app] build is green', [[{ text: 'open chat', data: callbackData(Intent.PickChat, 'chat-1') }]]);
  });

  it('says not connected, and sends nothing, when the owner has no linked chat', async () => {
    const { api, send } = fixture({});

    const response = await send(BODY);

    expect(await response.json()).toEqual({ outcome: 'not_connected' });
    expect(api.send).not.toHaveBeenCalled();
  });

  it('never reaches a user linked in another org', async () => {
    const { api, send } = fixture({ 'org-b:user-a': 99, 'org-b:user-b': 98 });

    const response = await send(BODY);

    expect(await response.json()).toEqual({ outcome: 'not_connected' });
    expect(api.send).not.toHaveBeenCalled();
  });

  it('refuses the eleventh message of the hour from one agent in one project', async () => {
    const { api, send } = fixture();

    for (let n = 0; n < NOTIFY_LIMIT_PER_HOUR; n++) {
      expect((await send(BODY)).status).toBe(Http.Ok);
    }
    const response = await send(BODY);

    expect(response.status).toBe(Http.TooManyRequests);
    expect(await response.json()).toEqual({ outcome: 'limited' });
    expect(api.send).toHaveBeenCalledTimes(NOTIFY_LIMIT_PER_HOUR);
  });

  it('counts each agent and project on their own', async () => {
    const { send } = fixture();
    for (let n = 0; n < NOTIFY_LIMIT_PER_HOUR; n++) {
      await send(BODY);
    }

    expect((await send({ ...BODY, agent: 'Designer' })).status).toBe(Http.Ok);
    expect((await send({ ...BODY, project: 'other' })).status).toBe(Http.Ok);
  });

  it('logs every send', async () => {
    const { sent, send } = fixture();

    await send(BODY);

    expect(sent).toEqual([{ orgId: 'org-a', hostId: 'h1', project: 'my-app', agent: 'Growth', chars: BODY.text.length, sentAt: NOW }]);
  });

  it('refuses a message over the length limit', async () => {
    const { api, send } = fixture();

    const response = await send({ ...BODY, text: 'x'.repeat(NOTIFY_MAX_CHARS + 1) });

    expect(response.status).toBe(Http.BadRequest);
    expect(api.send).not.toHaveBeenCalled();
  });

  it('refuses an empty message', async () => {
    const { send } = fixture();

    expect((await send({ ...BODY, text: '   ' })).status).toBe(Http.BadRequest);
  });

  it('sends markup characters literally and never asks Telegram to parse them', async () => {
    const { send, text } = fixture();

    await send({ ...BODY, text: '<b>*bold*</b> [link](http://x) `code`' });

    expect(text()).toBe('[Growth · my-app] <b>*bold*</b> [link](http://x) `code`');
  });

  it('strips control characters from the text', async () => {
    const { send, text } = fixture();

    await send({ ...BODY, text: 'a\u0000b\u001b[31mc\nd' });

    expect(text()).toBe('[Growth · my-app] ab[31mc\nd');
  });

  it('cannot forge the label through the agent or project name', async () => {
    const { send, text } = fixture();

    await send({ ...BODY, agent: 'Growth] [Feega · billing\nurgent', project: 'p' });

    expect(text()).toBe('[Growth Feega · billing urgent · p] build is green');
  });

  it('sends no button when no chat is named', async () => {
    const { api, send } = fixture();

    await send({ text: 'hi', agent: 'Growth', project: 'my-app' });

    expect(api.send).toHaveBeenCalledWith(77, '[Growth · my-app] hi', undefined);
  });

  it('returns the host refusal untouched when the proof fails', async () => {
    const { api, send } = fixture({ 'org-a:user-a': 77 }, reject('invalid_proof', Http.Unauthorized));

    const response = await send(BODY);

    expect(response.status).toBe(Http.Unauthorized);
    expect(api.send).not.toHaveBeenCalled();
  });

  it('answers 503 when the bot is not configured', async () => {
    const store: NotifyStore = { linkOf: async () => ({ chatId: 1 }), sentSince: async () => 0, record: async () => undefined };

    const response = await notifyUser({ api: null, store, authenticate: async () => HOST, now: () => NOW }, HOST.id, 'p', BODY);

    expect(response.status).toBe(Http.Unavailable);
  });
});
