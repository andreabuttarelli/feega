import { randomBytes, randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, watchFile, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { hostKeyPair, type HostKeyPair } from '../../../../packages/share-protocol/src/host-proof';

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

export type BookStorage = { read: () => string | null; write: (text: string) => void; watch?: (changed: () => void) => void };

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
  watch: (changed) => void watchFile(path, { interval: WATCH_EVERY_MS, persistent: false }, changed)
});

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

export async function openBook(storage: BookStorage, ports: BookPorts = realBookPorts): Promise<DeviceBook> {
  const saved = loaded(storage) ?? { hostId: ports.random(), hostKey: await hostKeyPair(), port: null, devices: [], delivered: {} };
  const book = new DeviceBook(storage, ports, saved);
  book.save();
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

  save(): void {
    this.storage.write(JSON.stringify(this.kept));
  }

  setPort(port: number): void {
    this.saved.port = port;
    this.save();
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
    const device: Device = { id: this.ports.random(), name, publicKey, pairedAt: this.ports.now(), lastUsedAt: null, joined };
    const saved = this.saved;
    saved.revoked = saved.revoked?.filter((key) => key !== publicKey);
    saved.devices.push(device);
    this.save();
    this.added(device);

    return device;
  }

  revoke(id: string): void {
    this.drop(id, this.find(id)?.publicKey);
  }

  remove(id: string): void {
    this.drop(id);
  }

  private drop(id: string, revokedKey?: string): void {
    const saved = this.saved;
    saved.devices = saved.devices.filter((device) => device.id !== id);
    delete saved.delivered[id];
    if (revokedKey) {
      saved.revoked = [...(saved.revoked ?? []), revokedKey].slice(-REVOKED_KEPT);
    }

    this.save();
    this.dropped(id);
  }

  onRemoved(handle: (id: string) => void): () => void {
    this.removals.push(handle);

    return () => void (this.removals = this.removals.filter((each) => each !== handle));
  }

  touch(id: string): void {
    const device = this.find(id);
    if (!device) {
      return;
    }

    device.lastUsedAt = this.ports.now();
    this.save();
  }

  firstDelivery(id: string, messageId: string): boolean {
    const seen = (this.saved.delivered[id] ??= []);
    if (seen.includes(messageId)) {
      return false;
    }

    seen.push(messageId);
    seen.splice(0, Math.max(0, seen.length - DELIVERED_KEPT));
    this.save();

    return true;
  }
}
