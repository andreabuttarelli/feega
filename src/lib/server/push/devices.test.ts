import { describe, expect, it } from 'vitest';
import { fakeDb, type FakeDb } from '../cloud/testing/fake-db';
import { DEFAULT_SETTINGS } from '../../../../packages/share-protocol/src/push';
import { Http } from '../cloud/access';
import { VIEWING_TTL_MS, deviceStore } from './devices';

const NOW = Date.parse('2026-12-21T10:00:00.000Z');
const TOKEN = 'ExponentPushToken[abcdef123]';
const ME = { userId: 'ada', orgId: 'org-1' };

const store = (db: FakeDb) => deviceStore(() => db, () => NOW);
const register = (db: FakeDb, body: unknown, who = ME) => store(db).register(who, body);

const withTable = () => fakeDb({ mobile_devices: [] }, { unique: { mobile_devices: ['token'] } });

describe('register', () => {
  it('stores the token for the caller and never returns it', async () => {
    const db = withTable();

    const response = await register(db, { token: TOKEN, platform: 'ios' });
    const { device } = await response.json();

    expect(response.status).toBe(Http.Created);
    expect(device).toMatchObject({ platform: 'ios', settings: DEFAULT_SETTINGS });
    expect(JSON.stringify(device)).not.toContain('abcdef123');
    expect(db.tables.mobile_devices[0]).toMatchObject({ user_id: 'ada', org_id: 'org-1', token: TOKEN });
  });

  it('updates the same token instead of adding a second row, keeping the settings', async () => {
    const db = withTable();
    await register(db, { token: TOKEN, platform: 'ios', settings: { finished: false } });

    const again = await register(db, { token: TOKEN, platform: 'ios' });

    expect(db.tables.mobile_devices).toHaveLength(1);
    expect((await again.json()).device.settings.finished).toBe(false);
  });

  it.each([
    ['a token that is not an Expo token', { token: 'abc', platform: 'ios' }, 'invalid_device'],
    ['an unknown platform', { token: TOKEN, platform: 'windows' }, 'invalid_device'],
    ['unknown settings', { token: TOKEN, platform: 'ios', settings: { sound: true } }, 'invalid_settings']
  ])('refuses %s', async (_, body, error) => {
    const response = await register(withTable(), body);

    expect(response.status).toBe(Http.BadRequest);
    expect(await response.json()).toEqual({ error });
  });

  it('answers 409 when the token already belongs to someone else', async () => {
    const db = withTable();
    db.tables.mobile_devices.push({ id: 'x', token: TOKEN, user_id: 'bob', org_id: 'org-9', settings: {} });

    expect((await register(db, { token: TOKEN, platform: 'ios' })).status).toBe(Http.Conflict);
  });

  it('answers 503 while the table does not exist', async () => {
    const broken = { from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: '42P01', message: 'missing' } }) }) }) }) }) } as unknown as FakeDb;

    const response = await register(broken, { token: TOKEN, platform: 'ios' });

    expect(response.status).toBe(Http.Unavailable);
    expect(await response.json()).toEqual({ error: 'push_unavailable' });
  });
});

describe('settings', () => {
  const seeded = () => fakeDb({ mobile_devices: [{ id: 'd1', user_id: 'ada', org_id: 'org-1', platform: 'ios', token: TOKEN, settings: {} }, { id: 'd2', user_id: 'bob', org_id: 'org-1', platform: 'ios', token: 'ExponentPushToken[bobbob111]', settings: {} }] });

  it('changes only the keys sent', async () => {
    const db = seeded();

    const response = await store(db).update('ada', 'd1', { settings: { hideTitle: true } });

    expect((await response.json()).device.settings).toEqual({ ...DEFAULT_SETTINGS, hideTitle: true });
  });

  it('refuses settings that are not booleans', async () => {
    expect((await store(seeded()).update('ada', 'd1', { settings: { finished: 'no' } })).status).toBe(Http.BadRequest);
  });

  it('does not see the device of another user', async () => {
    const db = seeded();

    expect((await store(db).update('ada', 'd2', { settings: { hideTitle: true } })).status).toBe(Http.NotFound);
    expect(db.tables.mobile_devices[1]!.settings).toEqual({});
  });
});

describe('remove', () => {
  it('deletes the device of the caller and nobody else', async () => {
    const db = fakeDb({ mobile_devices: [{ id: 'd1', user_id: 'ada' }, { id: 'd2', user_id: 'bob' }] });

    expect((await store(db).remove('ada', 'd2')).status).toBe(Http.NoContent);
    expect(db.tables.mobile_devices).toHaveLength(2);

    expect((await store(db).remove('ada', 'd1')).status).toBe(Http.NoContent);
    expect(db.tables.mobile_devices.map((row) => row.id)).toEqual(['d2']);
  });
});

describe('viewing', () => {
  const seeded = () => fakeDb({ mobile_devices: [{ id: 'd1', user_id: 'ada' }] });

  it('marks the open chat for a minute and clears it with null', async () => {
    const db = seeded();

    expect((await store(db).viewing('ada', 'd1', { chat: 'c1' })).status).toBe(Http.NoContent);
    expect(db.tables.mobile_devices[0]).toMatchObject({ viewing_chat: 'c1', viewing_until: new Date(NOW + VIEWING_TTL_MS).toISOString() });

    await store(db).viewing('ada', 'd1', { chat: null });
    expect(db.tables.mobile_devices[0]).toMatchObject({ viewing_chat: null, viewing_until: null });
  });

  it('refuses a chat that is not text and a device that is not the caller\'s', async () => {
    const db = seeded();

    expect((await store(db).viewing('ada', 'd1', { chat: 5 })).status).toBe(Http.BadRequest);
    expect((await store(db).viewing('bob', 'd1', { chat: 'c1' })).status).toBe(Http.NotFound);
  });
});
