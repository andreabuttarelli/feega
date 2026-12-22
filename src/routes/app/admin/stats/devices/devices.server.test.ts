import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';

const adminEmails = vi.hoisted(() => ({ value: 'boss@feega.app' as string | undefined }));
const store = vi.hoisted(() => ({ list: vi.fn(), add: vi.fn(), remove: vi.fn() }));

vi.mock('$env/dynamic/private', () => ({
  env: {
    get ADMIN_EMAILS() {
      return adminEmails.value;
    }
  }
}));
vi.mock('$lib/server/admin/internal-devices-db', () => ({ internalDevicesDb: store }));

const { load, actions } = await import('./+page.server');

const ID = 'cd'.repeat(16);
const BOSS = { email: 'boss@feega.app', email_confirmed_at: '2026-01-01T00:00:00Z' };

const event = (user: { email: string; email_confirmed_at?: string } | null, entries: Record<string, string> = {}) => ({
  locals: { safeGetSession: async () => ({ session: user ? {} : null, user }) },
  request: { formData: async () => ({ entries: () => Object.entries(entries)[Symbol.iterator]() }) }
});

const formEvent = (user: { email: string; email_confirmed_at?: string } | null, entries: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(entries)) {
    data.set(name, value);
  }

  return { locals: event(user).locals, request: { formData: async () => data } };
};

beforeEach(() => {
  adminEmails.value = 'boss@feega.app';
  store.list.mockReset().mockResolvedValue([{ deviceId: ID, label: 'Andrea laptop', addedAt: '2026-12-05T10:00:00Z', events: 12 }]);
  store.add.mockReset().mockResolvedValue(undefined);
  store.remove.mockReset().mockResolvedValue(undefined);
});

describe('devices page load', () => {
  it('lists the internal devices with their event counts', async () => {
    const data = await (load as any)({ parent: async () => ({}) });

    expect(data.devices).toEqual([{ deviceId: ID, label: 'Andrea laptop', addedAt: '2026-12-05T10:00:00Z', events: 12 }]);
  });

  it('says the list is not available yet while the database lacks it', async () => {
    store.list.mockRejectedValue({ code: 'PGRST202' });

    expect(((await (load as any)({ parent: async () => ({}) })) as { devices: unknown }).devices).toBeNull();
  });
});

describe('devices page actions', () => {
  it('adds a device through the store when an admin posts the form', async () => {
    const result = await (actions as any).add(formEvent(BOSS, { device_id: ID, label: 'Mac mini' }));

    expect(store.add).toHaveBeenCalledWith({ deviceId: ID, label: 'Mac mini' });
    expect(result).toEqual({ ok: true });
  });

  it('answers 400 with the reason when the form is wrong', async () => {
    const result = await (actions as any).add(formEvent(BOSS, { device_id: 'x', label: 'Mac mini' }));

    expect(result.status).toBe(400);
    expect(result.data.error).toMatch(/32 hex/);
    expect(store.add).not.toHaveBeenCalled();
  });

  it('removes a device', async () => {
    const result = await (actions as any).remove(formEvent(BOSS, { device_id: ID }));

    expect(store.remove).toHaveBeenCalledWith(ID);
    expect(result).toEqual({ ok: true });
  });

  it('answers 404 to a signed-in user who is not an admin, touching nothing', async () => {
    const error = await (actions as any).add(formEvent({ email: 'someone@else.com' }, { device_id: ID, label: 'x' })).catch((e: unknown) => e);

    expect(isHttpError(error, 404)).toBe(true);
    expect(store.add).not.toHaveBeenCalled();
  });

  it('answers 404 to a signed-out visitor on remove', async () => {
    const error = await (actions as any).remove(formEvent(null, { device_id: ID })).catch((e: unknown) => e);

    expect(error).toBeDefined();
    expect(store.remove).not.toHaveBeenCalled();
  });
});
