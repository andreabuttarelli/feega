import { describe, expect, it } from 'vitest';
import { signComposio } from './composio-signature';
import { handleAppEvent, MAX_BODY_CHARS } from './event-handler';
import { memoryStore, type MemoryStore } from './memory-store';
import { configKeyOf, type Subscription } from './store';
import { applyApps } from './host-apps';
import { Check, syncOrg } from './sync';
import { composioTriggers } from './composio-triggers';
import { TriggerError, TriggerFailure, type ActiveTrigger, type TriggerPort } from './trigger-port';

const SECRET = 'whsec_test';
const NOW = Date.UTC(2026, 11, 22, 10, 0, 0);
const SLUG = 'LINEAR_ISSUE_CREATED_TRIGGER';
const CONFIG = { team_id: 't1' };

const envelope = (over: { trigger_id?: string; connected_account_id?: string; user_id?: string | null } = {}) => ({
  id: 'msg_1',
  type: 'composio.trigger.message',
  timestamp: '2026-12-22T10:00:00Z',
  metadata: { log_id: 'log_1', trigger_slug: SLUG, toolkit_slug: 'linear', trigger_id: 'ti_a', connected_account_id: 'ca_a', auth_config_id: 'ac_1', user_id: 'org-a', ...over },
  data: { action: 'create', type: 'Issue', url: 'https://linear.app/x/issue/1', data: { title: 'Fix the footer', labels: [{ name: 'design' }] } }
});

function post(body: unknown, { id = 'msg_1', at = NOW, secret = SECRET, sign = true }: { id?: string; at?: number; secret?: string; sign?: boolean } = {}) {
  const raw = typeof body === 'string' ? body : JSON.stringify(body);
  const stamp = String(Math.floor(at / 1000));
  const headers: Record<string, string> = { 'webhook-id': id, 'webhook-timestamp': stamp };
  sign && (headers['webhook-signature'] = signComposio(secret, id, stamp, raw));

  return new Request('https://feega.test/api/v1/apps/events', { method: 'POST', headers, body: raw });
}

function world(): { store: MemoryStore } {
  const store = memoryStore();
  store.hooks.a = { hookId: 'hk_a', hostId: 'host-a', orgId: 'org-a', routineId: 'issues' };
  store.hooks.b = { hookId: 'hk_b', hostId: 'host-b', orgId: 'org-b', routineId: 'issues' };

  return { store };
}

async function held(store: MemoryStore, orgId: string, triggerId: string, account: string) {
  await store.replaceHost(`host-${orgId.slice(-1)}`, orgId, [{ orgId, hostId: `host-${orgId.slice(-1)}`, routineId: 'issues', toolkit: 'linear', slug: SLUG, config: CONFIG }]);
  await store.addTrigger({ orgId, toolkit: 'linear', slug: SLUG, configKey: configKeyOf(CONFIG), triggerId, connectedAccountId: account });
}

const deps = (store: MemoryStore, secret: string | null = SECRET) => ({ store, secret: secret ?? undefined, now: () => NOW });

describe('POST app events', () => {
  it('queues the event data for the routine of the team that owns the trigger', async () => {
    const { store } = world();
    await held(store, 'org-a', 'ti_a', 'ca_a');

    const answer = await handleAppEvent(post(envelope()), deps(store));

    expect(answer.status).toBe(202);
    expect(await answer.json()).toEqual({ queued: 1, replayed: 0 });
    expect(store.queued).toEqual([expect.objectContaining({ orgId: 'org-a', hostId: 'host-a', routineId: 'issues', slug: SLUG, dedupe: 'msg_1', payload: envelope().data })]);
  });

  it('never delivers one team event to another team, even when both want the same event', async () => {
    const { store } = world();
    await held(store, 'org-a', 'ti_a', 'ca_a');
    await held(store, 'org-b', 'ti_b', 'ca_b');

    await handleAppEvent(post(envelope()), deps(store));

    expect(store.queued.map((event) => event.orgId)).toEqual(['org-a']);
  });

  it('drops an event whose connection or user is not the one the trigger was made for', async () => {
    const { store } = world();
    await held(store, 'org-a', 'ti_a', 'ca_a');

    const other = await handleAppEvent(post(envelope({ connected_account_id: 'ca_b' })), deps(store));
    const foreign = await handleAppEvent(post(envelope({ user_id: 'org-b' }), { id: 'msg_2' }), deps(store));

    expect([other.status, foreign.status]).toEqual([202, 202]);
    expect(store.queued).toEqual([]);
  });

  it('drops an event of a trigger it does not know', async () => {
    const { store } = world();

    expect(await (await handleAppEvent(post(envelope({ trigger_id: 'ti_unknown' })), deps(store))).json()).toEqual({ ignored: true });
    expect(store.queued).toEqual([]);
  });

  it('drops a repeated delivery by the event id', async () => {
    const { store } = world();
    await held(store, 'org-a', 'ti_a', 'ca_a');

    await handleAppEvent(post(envelope()), deps(store));
    const again = await handleAppEvent(post(envelope()), deps(store));

    expect(await again.json()).toEqual({ queued: 0, replayed: 1 });
    expect(store.queued).toHaveLength(1);
  });

  it('refuses a forged, unsigned or old request and queues nothing', async () => {
    const { store } = world();
    await held(store, 'org-a', 'ti_a', 'ca_a');

    const forged = await handleAppEvent(post(envelope(), { secret: 'other' }), deps(store));
    const unsigned = await handleAppEvent(post(envelope(), { sign: false }), deps(store));
    const old = await handleAppEvent(post(envelope(), { at: NOW - 6 * 60_000 }), deps(store));

    expect([forged.status, unsigned.status, old.status]).toEqual([401, 401, 401]);
    expect(store.queued).toEqual([]);
  });

  it('refuses a body over the size limit before reading it as an event', async () => {
    const { store } = world();

    const answer = await handleAppEvent(post('x'.repeat(MAX_BODY_CHARS + 1)), deps(store));

    expect(answer.status).toBe(413);
  });

  it('is off without the webhook secret', async () => {
    const { store } = world();

    expect((await handleAppEvent(post(envelope()), deps(store, null))).status).toBe(503);
  });
});

function fakePort(accounts: Record<string, string[]>) {
  const created: string[] = [];
  const removed: string[] = [];
  let alive: ActiveTrigger[] = [];
  let next = 0;
  const port: TriggerPort = {
    connected: async () => ['linear'],
    appName: async (slug) => slug,
    connectors: async () => ({}),
    accounts: async (org) => accounts[org] ?? [],
    create: async (org, key) => {
      if (!(accounts[org] ?? []).length) {
        throw new TriggerError('not connected', TriggerFailure.NotConnected);
      }
      const triggerId = `ti_${++next}`;
      created.push(`${org}:${key.slug}`);
      alive.push({ triggerId, slug: key.slug, connectedAccountId: accounts[org][0] });

      return { triggerId, connectedAccountId: accounts[org][0] };
    },
    remove: async (id) => {
      removed.push(id);
      alive = alive.filter((one) => one.triggerId !== id);
    },
    active: async (ids) => alive.filter((one) => ids.includes(one.connectedAccountId)),
    kinds: async () => []
  };

  return { port, created, removed, kill: (id: string) => (alive = alive.filter((one) => one.triggerId !== id)), stray: (one: ActiveTrigger) => alive.push(one) };
}

const want = (hostId: string, routineId: string, config: Record<string, unknown> = CONFIG): Subscription => ({ orgId: 'org-a', hostId, routineId, toolkit: 'linear', slug: SLUG, config });

describe('a host registering its app routines', () => {
  const host = { id: 'host-a', orgId: 'org-a' };

  it('replaces the subscriptions of that host only and makes the trigger', async () => {
    const { store } = world();
    const fake = fakePort({ 'org-a': ['ca_a'] });
    await store.replaceHost('host-z', 'org-a', [{ ...want('host-z', 'other'), config: { team_id: 'zz' } }]);

    const applied = await applyApps({ store, port: fake.port }, host, [{ routine: 'issues', app: 'linear', event: SLUG, config: CONFIG }]);

    expect(applied).toEqual({ ok: true, skipped: [], pending: false });
    expect((await store.subscriptions('org-a')).map((sub) => sub.hostId).sort()).toEqual(['host-a', 'host-z']);
  });

  it('refuses a malformed list and changes nothing', async () => {
    const { store } = world();
    const fake = fakePort({ 'org-a': ['ca_a'] });

    expect(await applyApps({ store, port: fake.port }, host, [{ routine: 'Bad Id', app: 'linear', event: SLUG }])).toEqual({ ok: false, error: 'invalid_routines' });
    expect(await store.subscriptions('org-a')).toEqual([]);
  });

  it('keeps the subscription and answers pending when Composio is down', async () => {
    const { store } = world();
    const fake = fakePort({ 'org-a': ['ca_a'] });
    fake.port.create = async () => {
      throw new TriggerError('down', TriggerFailure.Unavailable);
    };

    const applied = await applyApps({ store, port: fake.port }, host, [{ routine: 'issues', app: 'linear', event: SLUG }]);

    expect(applied).toEqual({ ok: true, skipped: [], pending: true });
    expect(await store.subscriptions('org-a')).toHaveLength(1);
  });
});

describe('app triggers of a team', () => {
  it('makes one trigger for several routines that want the same event', async () => {
    const { store } = world();
    const fake = fakePort({ 'org-a': ['ca_a'] });
    await store.replaceHost('host-a', 'org-a', [want('host-a', 'one'), want('host-a', 'two')]);

    await syncOrg({ store, port: fake.port }, 'org-a', Check.Local);

    expect(fake.created).toEqual([`org-a:${SLUG}`]);
  });

  it('removes the trigger when the last routine that wanted it is gone', async () => {
    const { store } = world();
    const fake = fakePort({ 'org-a': ['ca_a'] });
    await store.replaceHost('host-a', 'org-a', [want('host-a', 'one')]);
    await syncOrg({ store, port: fake.port }, 'org-a', Check.Local);

    await store.replaceHost('host-a', 'org-a', []);
    const report = await syncOrg({ store, port: fake.port }, 'org-a', Check.Local);

    expect(report.removed).toBe(1);
    expect(fake.removed).toEqual(['ti_1']);
    expect(await store.triggers('org-a')).toEqual([]);
  });

  it('keeps a trigger a second routine still wants', async () => {
    const { store } = world();
    const fake = fakePort({ 'org-a': ['ca_a'] });
    await store.replaceHost('host-a', 'org-a', [want('host-a', 'one'), want('host-a', 'two')]);
    await syncOrg({ store, port: fake.port }, 'org-a', Check.Local);

    await store.replaceHost('host-a', 'org-a', [want('host-a', 'two')]);
    await syncOrg({ store, port: fake.port }, 'org-a', Check.Local);

    expect(fake.removed).toEqual([]);
  });

  it('skips an app that is not connected and says why', async () => {
    const { store } = world();
    const fake = fakePort({});
    await store.replaceHost('host-a', 'org-a', [want('host-a', 'one')]);

    expect((await syncOrg({ store, port: fake.port }, 'org-a', Check.Local)).skipped).toEqual(['linear is not connected']);
  });

  it('leaves a trigger Feega never created alone and counts it', async () => {
    const { store } = world();
    const fake = fakePort({ 'org-a': ['ca_a'] });
    await store.replaceHost('host-a', 'org-a', [want('host-a', 'one')]);
    await syncOrg({ store, port: fake.port }, 'org-a', Check.Local);
    fake.stray({ triggerId: 'ti_by_hand', slug: 'GMAIL_NEW_GMAIL_MESSAGE', connectedAccountId: 'ca_a' });

    const report = await syncOrg({ store, port: fake.port }, 'org-a', Check.Remote);

    expect(fake.removed).toEqual([]);
    expect(report).toMatchObject({ orphans: 0, foreign: 1 });
  });

  it('finds the orphan of a write that failed after Composio made the trigger', async () => {
    const { store } = world();
    const fake = fakePort({ 'org-a': ['ca_a'] });
    await store.replaceHost('host-a', 'org-a', [want('host-a', 'one')]);
    const record = store.addTrigger;
    store.addTrigger = async () => {
      throw new Error('db down');
    };
    await expect(syncOrg({ store, port: fake.port }, 'org-a', Check.Local)).rejects.toThrow('db down');

    store.addTrigger = record;
    await store.replaceHost('host-a', 'org-a', []);
    const report = await syncOrg({ store, port: fake.port }, 'org-a', Check.Remote);

    expect(report.orphans).toBe(1);
    expect(fake.removed).toEqual(['ti_1']);
  });

  it('keeps the record of a trigger until Composio confirms its removal', async () => {
    const { store } = world();
    const fake = fakePort({ 'org-a': ['ca_a'] });
    await store.replaceHost('host-a', 'org-a', [want('host-a', 'one')]);
    await syncOrg({ store, port: fake.port }, 'org-a', Check.Local);
    await store.replaceHost('host-a', 'org-a', []);
    fake.port.remove = async () => {
      throw new TriggerError('down', TriggerFailure.Unavailable);
    };

    await expect(syncOrg({ store, port: fake.port }, 'org-a', Check.Local)).rejects.toThrow('down');

    expect((await store.triggers('org-a')).map((one) => one.triggerId)).toEqual(['ti_1']);
  });

  it('the hourly check restores a trigger Composio lost', async () => {
    const { store } = world();
    const fake = fakePort({ 'org-a': ['ca_a'] });
    await store.replaceHost('host-a', 'org-a', [want('host-a', 'one')]);
    await syncOrg({ store, port: fake.port }, 'org-a', Check.Local);
    fake.kill('ti_1');

    const report = await syncOrg({ store, port: fake.port }, 'org-a', Check.Remote);

    expect(report).toMatchObject({ restored: 1, orphans: 0 });
    expect(fake.removed).toEqual([]);
    expect((await store.triggers('org-a')).map((one) => one.triggerId)).toEqual(['ti_2']);
  });
});

describe('what a routine is given of an app event', () => {
  it('has no message text', async () => {
    const { store } = world();
    await held(store, 'org-a', 'ti_a', 'ca_a');

    await handleAppEvent(post({ ...envelope(), data: { subject: 'Refund', message_text: 'PRIVATE' } }), deps(store));

    expect(store.queued[0].payload).toEqual({ subject: 'Refund' });
  });
});

describe('the name of an app', () => {
  const named = (fetcher: typeof fetch) => composioTriggers({ apiKey: 'k', fetcher }).appName('googlecalendar');

  it('is the one the app gives itself', async () => {
    expect(await named(async () => new Response(JSON.stringify({ name: 'Google Calendar' })))).toBe('Google Calendar');
  });

  it('starts with a capital when it cannot be read', async () => {
    expect(await named(async () => new Response('', { status: 500 }))).toBe('Googlecalendar');
  });
});
