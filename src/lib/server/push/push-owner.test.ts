import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, PushKind } from '../../../../packages/share-protocol/src/push';
import type { HostRow } from '../cloud/host-registry';
import { Http } from '../cloud/access';
import { PUSH_LIMIT_PER_HOUR, pushToOwner, PushOutcome, PushUnavailable, type Device, type ExpoMessage, type PushDeps, type PushStore, type SendRow, type Ticket } from './push-owner';

const NOW = 1_800_000_000_000;
const OWNER = 'owner';
const HOST = { id: 'hostaaaaaa', org_id: 'org-1', owner_user_id: OWNER } as unknown as HostRow;

const device = (over: Partial<Device> = {}): Device => ({ id: 'd1', orgId: 'org-1', userId: OWNER, token: 'ExponentPushToken[aaa]', platform: 'ios', settings: DEFAULT_SETTINGS, viewingChat: null, viewingUntil: null, ...over });

type Fixture = { deps: PushDeps; sent: ExpoMessage[][]; recorded: SendRow[]; removed: string[]; queried: string[] };

const fixture = (devices: Device[], over: { recent?: number; tickets?: (messages: ExpoMessage[]) => Ticket[]; authenticated?: HostRow | Response; unavailable?: boolean } = {}): Fixture => {
  const out: Fixture = { deps: null as never, sent: [], recorded: [], removed: [], queried: [] };
  const store: PushStore = {
    async devicesOf(userId) {
      out.queried.push(userId);
      if (over.unavailable) {
        throw new PushUnavailable();
      }
      return devices.filter((each) => each.userId === userId);
    },
    sentSince: async () => over.recent ?? 0,
    record: async (rows) => void out.recorded.push(...rows),
    remove: async (ids) => void out.removed.push(...ids)
  };
  out.deps = {
    store,
    expo: { send: async (messages) => (out.sent.push(messages), over.tickets ? over.tickets(messages) : messages.map((_, index) => ({ id: `t${index}`, gone: false }))) },
    authenticate: async () => over.authenticated ?? HOST,
    now: () => NOW
  };

  return out;
};

const body = (...events: unknown[]) => ({ events });
const answer = { kind: PushKind.Answer, agent: 'Claude', chat: 'c1', title: 'Fix the header' };

describe('pushToOwner', () => {
  it('returns the host refusal untouched', async () => {
    const refused = new Response('no', { status: Http.Unauthorized });
    const run = fixture([device()], { authenticated: refused });

    expect(await pushToOwner(run.deps, HOST.id, 'proof', body(answer))).toBe(refused);
    expect(run.sent).toEqual([]);
  });

  it('refuses events that are not valid', async () => {
    const run = fixture([device()]);

    expect((await pushToOwner(run.deps, HOST.id, 'p', { events: [] })).status).toBe(Http.BadRequest);
  });

  it('notifies only the owner of the host, whatever the request names', async () => {
    const run = fixture([device(), device({ id: 'd2', userId: 'someone-else', token: 'ExponentPushToken[bbb]' })]);

    await pushToOwner(run.deps, HOST.id, 'p', { ...body(answer), user: 'someone-else', userId: 'someone-else', to: 'ExponentPushToken[bbb]' });

    expect(run.queried).toEqual([OWNER]);
    expect(run.sent.flat().map((message) => message.to)).toEqual(['ExponentPushToken[aaa]']);
  });

  it('says no_devices and sends nothing when the owner has none', async () => {
    const run = fixture([]);

    const response = await pushToOwner(run.deps, HOST.id, 'p', body(answer));

    expect(await response.json()).toMatchObject({ outcome: PushOutcome.NoDevices });
    expect(run.sent).toEqual([]);
  });

  it('answers 503 while the table does not exist yet', async () => {
    const run = fixture([], { unavailable: true });

    const response = await pushToOwner(run.deps, HOST.id, 'p', body(answer));

    expect(response.status).toBe(Http.Unavailable);
    expect(await response.json()).toEqual({ error: 'push_unavailable' });
  });

  it('sends one message per device with names and kind only', async () => {
    const run = fixture([device(), device({ id: 'd2', token: 'ExponentPushToken[bbb]' })]);

    const response = await pushToOwner(run.deps, HOST.id, 'p', body({ ...answer, prompt: 'do the secret thing' }));

    expect(await response.json()).toEqual({ outcome: PushOutcome.Sent, devices: 2 });
    expect(run.sent[0]).toHaveLength(2);
    expect(run.sent[0]![0]).toMatchObject({ title: 'Claude', body: 'Needs your answer in "Fix the header"', channelId: 'answers' });
    expect(JSON.stringify(run.sent)).not.toContain('secret thing');
    expect(run.recorded.map((row) => row.deviceId)).toEqual(['d1', 'd2']);
  });

  it('honours the hidden title of one device and not the other', async () => {
    const run = fixture([device({ settings: { ...DEFAULT_SETTINGS, hideTitle: true } }), device({ id: 'd2', token: 'ExponentPushToken[bbb]' })]);

    await pushToOwner(run.deps, HOST.id, 'p', body(answer));

    expect(run.sent[0]!.map((message) => message.body)).toEqual(['Needs your answer', 'Needs your answer in "Fix the header"']);
  });

  it('says muted when every device switched the kind off', async () => {
    const run = fixture([device({ settings: { ...DEFAULT_SETTINGS, answers: false } })]);

    expect(await (await pushToOwner(run.deps, HOST.id, 'p', body(answer))).json()).toMatchObject({ outcome: PushOutcome.Muted });
    expect(run.sent).toEqual([]);
  });

  it('skips a chat the phone has open, until the mark expires', async () => {
    const watching = device({ viewingChat: 'c1', viewingUntil: NOW + 30_000 });

    const open = fixture([watching]);
    expect(await (await pushToOwner(open.deps, HOST.id, 'p', body(answer))).json()).toMatchObject({ outcome: PushOutcome.Viewing });
    expect(open.sent).toEqual([]);

    const stale = fixture([{ ...watching, viewingUntil: NOW - 1 }]);
    expect(await (await pushToOwner(stale.deps, HOST.id, 'p', body(answer))).json()).toMatchObject({ outcome: PushOutcome.Sent });
  });

  it('still notifies about other chats while one is open', async () => {
    const run = fixture([device({ viewingChat: 'c1', viewingUntil: NOW + 30_000 })]);

    await pushToOwner(run.deps, HOST.id, 'p', body(answer, { ...answer, chat: 'c2' }));

    expect(run.sent[0]![0]).toMatchObject({ data: { chat: 'c2' } });
  });

  it('limits a user per hour', async () => {
    const run = fixture([device()], { recent: PUSH_LIMIT_PER_HOUR });

    const response = await pushToOwner(run.deps, HOST.id, 'p', body(answer));

    expect(response.status).toBe(Http.TooManyRequests);
    expect(await response.json()).toMatchObject({ outcome: PushOutcome.Limited });
    expect(run.sent).toEqual([]);
  });

  it('removes a device Expo says is gone', async () => {
    const run = fixture([device(), device({ id: 'd2', token: 'ExponentPushToken[bbb]' })], { tickets: () => [{ id: null, gone: true }, { id: 't1', gone: false }] });

    const response = await pushToOwner(run.deps, HOST.id, 'p', body(answer));

    expect(run.removed).toEqual(['d1']);
    expect(await response.json()).toEqual({ outcome: PushOutcome.Sent, devices: 1 });
  });
});
