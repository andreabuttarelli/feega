import { DEFAULT_SETTINGS, type PushSettings } from '../../../packages/share-protocol/src/push';
import type { Api } from '../transport/relay';

export const DEVICE_ID_KEY = 'feega.push.deviceId';
export const SIGN_OUT_TIMEOUT_MS = 3000;

const DEVICES_PATH = '/api/v1/me/devices';
const HTTP_OK = 200;
const HTTP_CREATED = 201;

export enum PushPlatform {
  Ios = 'ios',
  Android = 'android'
}

export enum PushPermission {
  Granted = 'granted',
  NotGranted = 'not-granted'
}

export enum SwitchState {
  On = 'on',
  Off = 'off'
}

export type Device = {
  id: string;
  platform: PushPlatform;
  settings: PushSettings;
  lastSeenAt: string | null;
};

export type DeviceStore = {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string) => Promise<unknown>;
  remove: (key: string) => Promise<unknown>;
};

export type PushTokenPort = {
  platform: () => PushPlatform | null;
  permission: () => Promise<PushPermission>;
  token: () => Promise<string | null>;
};

const jsonHeaders = (token: string): Record<string, string> => ({
  authorization: `Bearer ${token}`,
  'content-type': 'application/json'
});

const authHeaders = (token: string): Record<string, string> => ({
  authorization: `Bearer ${token}`
});

const parseDevice = (raw: unknown, fallback: PushPlatform): Device | null => {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const record = (raw as { device?: Record<string, unknown> }).device;
  if (!record || typeof record.id !== 'string' || record.id === '') {
    return null;
  }

  const platform = record.platform === PushPlatform.Android ? PushPlatform.Android : record.platform === PushPlatform.Ios ? PushPlatform.Ios : fallback;
  const settings = record.settings && typeof record.settings === 'object' ? { ...DEFAULT_SETTINGS, ...(record.settings as Partial<PushSettings>) } : { ...DEFAULT_SETTINGS };
  const lastSeenAt = typeof record.lastSeenAt === 'string' ? record.lastSeenAt : null;

  return { id: record.id, platform, settings, lastSeenAt };
};

const within = (work: Promise<unknown>, ms: number): Promise<void> =>
  new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, ms);
    work.then(done, done);
  });

export class DeviceRegistry {
  private device: Device | null = null;
  private epoch = 0;
  private pending: Promise<Device | null> | null = null;
  private readonly keyTicks = new Map<keyof PushSettings, number>();
  private readonly listeners = new Set<() => void>();

  constructor(private readonly port: PushTokenPort, private readonly store: DeviceStore) {}

  current(): Device | null {
    return this.device;
  }

  watch(listener: () => void): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  register(api: Api | null): Promise<Device | null> {
    if (!api) {
      return Promise.resolve(null);
    }

    if (this.pending) {
      return this.pending;
    }

    const work = this.doRegister(api).finally(() => {
      if (this.pending === work) {
        this.pending = null;
      }
    });
    this.pending = work;

    return work;
  }

  async setSetting(api: Api | null, key: keyof PushSettings, next: SwitchState): Promise<boolean> {
    if (!api || !this.device) {
      return false;
    }

    const wanted = next === SwitchState.On;
    const previous = this.device.settings[key];
    const id = this.device.id;
    const epoch = this.epoch;
    const ticket = (this.keyTicks.get(key) ?? 0) + 1;
    this.keyTicks.set(key, ticket);
    this.device = { ...this.device, settings: { ...this.device.settings, [key]: wanted } };
    this.notify();

    try {
      const reply = await api.send(`${api.base}${DEVICES_PATH}/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: jsonHeaders(api.token),
        body: JSON.stringify({ settings: { [key]: wanted } })
      });

      if (reply.status !== HTTP_OK) {
        this.rollback(epoch, id, key, ticket, previous);

        return false;
      }

      const parsed = parseDevice(await reply.json().catch(() => null), this.device.platform);
      if (parsed && this.isCurrentKey(epoch, id, key, ticket)) {
        this.device = { ...this.device, settings: { ...this.device.settings, [key]: parsed.settings[key] } };
        this.notify();
      }

      return true;
    } catch {
      this.rollback(epoch, id, key, ticket, previous);

      return false;
    }
  }

  async setViewing(api: Api | null, chat: string | null): Promise<void> {
    if (!api || !this.device) {
      return;
    }

    try {
      await api.send(`${api.base}${DEVICES_PATH}/${encodeURIComponent(this.device.id)}/viewing`, {
        method: 'PUT',
        headers: jsonHeaders(api.token),
        body: JSON.stringify({ chat })
      });
    } catch {
      return;
    }
  }

  async unregister(api: Api | null, waitMs: number = SIGN_OUT_TIMEOUT_MS): Promise<void> {
    this.epoch += 1;
    const id = this.device?.id ?? (await this.store.get(DEVICE_ID_KEY).catch(() => null));
    this.clearLocal();
    await this.store.remove(DEVICE_ID_KEY).catch(() => undefined);

    if (!api || !id) {
      return;
    }

    await within(this.forget(api, id), waitMs);
  }

  reset(): void {
    this.epoch += 1;
    this.clearLocal();
  }

  private forget(api: Api, id: string): Promise<unknown> {
    return api.send(`${api.base}${DEVICES_PATH}/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeaders(api.token) }).catch(() => undefined);
  }

  private async doRegister(api: Api): Promise<Device | null> {
    const platform = this.port.platform();
    if (!platform) {
      return null;
    }

    const epoch = this.epoch;
    const allowed = await this.port.permission().catch(() => PushPermission.NotGranted);
    if (allowed !== PushPermission.Granted) {
      return null;
    }

    const token = await this.port.token().catch(() => null);
    if (!token || this.epoch !== epoch) {
      return null;
    }

    try {
      const reply = await api.send(`${api.base}${DEVICES_PATH}`, {
        method: 'POST',
        headers: jsonHeaders(api.token),
        body: JSON.stringify({ token, platform })
      });

      if (reply.status !== HTTP_CREATED) {
        return null;
      }

      const parsed = parseDevice(await reply.json().catch(() => null), platform);
      if (!parsed) {
        return null;
      }

      if (this.epoch !== epoch) {
        await this.forget(api, parsed.id);

        return null;
      }

      this.device = parsed;
      this.keyTicks.clear();
      await this.store.set(DEVICE_ID_KEY, parsed.id).catch(() => undefined);
      this.notify();

      return parsed;
    } catch {
      return null;
    }
  }

  private isCurrentKey(epoch: number, id: string, key: keyof PushSettings, ticket: number): boolean {
    return this.epoch === epoch && this.device?.id === id && this.keyTicks.get(key) === ticket;
  }

  private rollback(epoch: number, id: string, key: keyof PushSettings, ticket: number, previous: boolean): void {
    if (!this.isCurrentKey(epoch, id, key, ticket) || !this.device) {
      return;
    }

    this.device = { ...this.device, settings: { ...this.device.settings, [key]: previous } };
    this.notify();
  }

  private clearLocal(): void {
    if (this.device === null) {
      return;
    }

    this.device = null;
    this.keyTicks.clear();
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}
