import { randomBytes, randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, watchFile, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { hostKeyPair, type HostKeyPair } from '../../../../packages/share-protocol/src/host-proof';
import { fileLock } from './file-lock';

export const PHONE_BOOK_ENV = 'FEEGA_PHONE_BOOK';

const PHONE_BOOK = join('.config', 'feega', 'phone-pairing.json');
const DELIVERED_KEPT = 300;
const REVOKED_KEPT = 200;
const ID_BYTES = 16;
const PRIVATE_FILE = 0o600;
const WATCH_EVERY_MS = 1000;

export enum Joined {
  Code = 'code',
  Account = 'account'
}

export type Device = { id: string; name: string; publicKey: string; pairedAt: number; lastUsedAt: number | null; joined?: Joined };

export type BookStorage = { read: () => string | null; write: (text: string) => void; watch?: (changed: () => void) => void; locked?: <T>(run: () => T) => T };

export type BookPorts = { now: () => number; random: () => string };

type Saved = { hostId: string; hostKey: HostKeyPair; port: number | null; devices: Device[]; delivered: Record<string, string[]>; revoked?: string[] };

export const realBookPorts: BookPorts = { now: Date.now, random: () => randomBytes(ID_BYTES).toString('hex') };

export const fileStorage = (path: string): BookStorage => ({
  read: () => (existsSync(path) ? readFileSync(path, 'utf8') : null),
  write: (text) => {
    mkdirSync(dirname(path), { recursive: true });
    const partial = `${path}.${randomUUID()}.tmp`;
    writeFileSync(partial, text, { mode: PRIVATE_FILE });
    chmodSync(partial, PRIVATE_FILE);
    renameSync(partial, path);
  },
  watch: (changed) => void watchFile(path, { interval: WATCH_EVERY_MS, persistent: false }, changed),
  locked: fileLock(path)
});

const underLock = <T>(storage: BookStorage, run: () => T): T => (storage.locked ? storage.locked(run) : run());

const isThere = (storage: BookStorage): boolean => {
  try {
    return storage.read() !== null;
  } catch {
    return true;
  }
};

const loaded = (storage: BookStorage): Saved | null => {
  try {
    const saved = JSON.parse(storage.read() ?? 'null') as Saved | null;

    return saved?.hostId && saved.hostKey?.privateKey && Array.isArray(saved.devices) ? { ...saved, delivered: saved.delivered ?? {} } : null;
  } catch {
    return null;
  }
};

export const phoneBookPath = (env: NodeJS.ProcessEnv = process.env): string => env[PHONE_BOOK_ENV] ?? join(homedir(), PHONE_BOOK);

export const hasPairedPhone = (storage: BookStorage): boolean => (loaded(storage)?.devices.length ?? 0) > 0;

const created = async (storage: BookStorage, ports: BookPorts): Promise<Saved> => {
  const fresh: Saved = { hostId: ports.random(), hostKey: await hostKeyPair(), port: null, devices: [], delivered: {} };

  return underLock(storage, () => {
    isThere(storage) || storage.write(JSON.stringify(fresh));

    return loaded(storage) ?? fresh;
  });
};

export async function openBook(storage: BookStorage, ports: BookPorts = realBookPorts): Promise<DeviceBook> {
  const book = new DeviceBook(storage, ports, loaded(storage) ?? (await created(storage, ports)));
  storage.watch?.(() => book.refresh());

  return book;
}

export class DeviceBook {
  private removals: ((id: string) => void)[] = [];
  private additions: ((device: Device) => void)[] = [];

  constructor(
    private storage: BookStorage,
    private ports: BookPorts,
    private kept: Saved
  ) {}

  private get saved(): Saved {
    this.refresh();

    return this.kept;
  }

  refresh(): void {
    const before = this.kept;
    this.kept = loaded(this.storage) ?? before;
    const present = new Set(this.kept.devices.map((device) => device.id));
    before.devices.filter((device) => !present.has(device.id)).forEach((device) => this.dropped(device.id));
    const known = new Set(before.devices.map((device) => device.id));
    this.kept.devices.filter((device) => !known.has(device.id)).forEach((device) => this.added(device));
  }

  private added(device: Device): void {
    this.additions.forEach((handle) => handle(device));
  }

  onAdded(handle: (device: Device) => void): void {
    this.additions.push(handle);
  }

  private dropped(id: string): void {
    this.removals.forEach((handle) => handle(id));
  }

  get hostId(): string {
    return this.saved.hostId;
  }

  get hostKey(): HostKeyPair {
    return this.saved.hostKey;
  }

  get port(): number | null {
    return this.saved.port;
  }

  private change<T>(edit: (saved: Saved) => T): T {
    return underLock(this.storage, () => {
      const saved = this.saved;
      const result = edit(saved);
      this.storage.write(JSON.stringify(saved));

      return result;
    });
  }

  setPort(port: number): void {
    this.change((saved) => void (saved.port = port));
  }

  devices(): Device[] {
    return [...this.saved.devices];
  }

  find(id: string): Device | null {
    return this.saved.devices.find((device) => device.id === id) ?? null;
  }

  findKey(publicKey: string): Device | null {
    return this.saved.devices.find((device) => device.publicKey === publicKey) ?? null;
  }

  isRevoked(publicKey: string): boolean {
    return this.saved.revoked?.includes(publicKey) ?? false;
  }

  add({ name, publicKey, joined = Joined.Code }: { name: string; publicKey: string; joined?: Joined }): Device {
    const device = this.fresh(name, publicKey, joined);
    this.change((saved) => {
      saved.revoked = joined === Joined.Code ? saved.revoked?.filter((key) => key !== publicKey) : saved.revoked;
      saved.devices.push(device);
    });
    this.added(device);

    return device;
  }

  join({ name, publicKey }: { name: string; publicKey: string }): { device: Device; kept: boolean } | null {
    const joined = this.change((saved) => {
      if (saved.revoked?.includes(publicKey)) {
        return null;
      }

      const known = saved.devices.find((each) => each.publicKey === publicKey);
      const device = known ?? this.fresh(name, publicKey, Joined.Account);
      device.lastUsedAt = this.ports.now();
      known || saved.devices.push(device);

      return { device, kept: known !== undefined };
    });
    joined && !joined.kept && this.added(joined.device);

    return joined;
  }

  private fresh(name: string, publicKey: string, joined: Joined): Device {
    return { id: this.ports.random(), name, publicKey, pairedAt: this.ports.now(), lastUsedAt: null, joined };
  }

  revoke(id: string): void {
    this.drop(id, this.find(id)?.publicKey);
  }

  remove(id: string): void {
    this.drop(id);
  }

  private drop(id: string, revokedKey?: string): void {
    this.change((saved) => {
      saved.devices = saved.devices.filter((device) => device.id !== id);
      delete saved.delivered[id];
      if (revokedKey) {
        saved.revoked = [...(saved.revoked ?? []), revokedKey].slice(-REVOKED_KEPT);
      }
    });
    this.dropped(id);
  }

  onRemoved(handle: (id: string) => void): () => void {
    this.removals.push(handle);

    return () => void (this.removals = this.removals.filter((each) => each !== handle));
  }

  touch(id: string): void {
    this.find(id) &&
      this.change((saved) => {
        const device = saved.devices.find((each) => each.id === id);
        device && (device.lastUsedAt = this.ports.now());
      });
  }

  firstDelivery(id: string, messageId: string): boolean {
    return underLock(this.storage, () => {
      if (this.saved.delivered[id]?.includes(messageId)) {
        return false;
      }

      this.change((saved) => {
        const seen = (saved.delivered[id] ??= []);
        seen.push(messageId);
        seen.splice(0, Math.max(0, seen.length - DELIVERED_KEPT));
      });

      return true;
    });
  }
}
