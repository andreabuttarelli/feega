import type { StoredSnap } from './canvas-snaps';

export const SNAP_MAX_ENTRIES = 60;
export const SNAP_MAX_BYTES = 30 * 1024 * 1024;

function snapBytes(snap: StoredSnap): number {
  let total = snap.url.length;

  if (snap.branches) {
    for (const branch of snap.branches) {
      total += branch.url.length;
    }
  }

  return total;
}

export class SnapLru extends Map<string, StoredSnap> {
  private readonly maxEntries: number;
  private readonly maxBytes: number;
  private readonly sizes = new Map<string, number>();
  private totalBytes = 0;

  constructor(maxEntries = SNAP_MAX_ENTRIES, maxBytes = SNAP_MAX_BYTES) {
    super();
    this.maxEntries = maxEntries;
    this.maxBytes = maxBytes;
  }

  get bytes(): number {
    return this.totalBytes;
  }

  override get(key: string): StoredSnap | undefined {
    const value = super.get(key);
    if (value === undefined) {
      return undefined;
    }

    super.delete(key);
    super.set(key, value);

    return value;
  }

  override set(key: string, value: StoredSnap): this {
    const previous = this.sizes.get(key);
    if (previous !== undefined) {
      this.totalBytes -= previous;
      super.delete(key);
    }

    const bytes = snapBytes(value);
    super.set(key, value);
    this.sizes.set(key, bytes);
    this.totalBytes += bytes;
    this.evict();

    return this;
  }

  override delete(key: string): boolean {
    const bytes = this.sizes.get(key);
    if (bytes !== undefined) {
      this.totalBytes -= bytes;
      this.sizes.delete(key);
    }

    return super.delete(key);
  }

  override clear(): void {
    this.sizes.clear();
    this.totalBytes = 0;
    super.clear();
  }

  private evict(): void {
    while (this.size > this.maxEntries || (this.totalBytes > this.maxBytes && this.size > 1)) {
      const oldest = this.keys().next().value;
      if (oldest === undefined) {
        return;
      }

      this.delete(oldest);
    }
  }
}

export const sessionSnaps = new SnapLru();
