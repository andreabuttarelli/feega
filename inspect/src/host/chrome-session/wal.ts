const WAL_MAGICS = [0x377f0682, 0x377f0683];
const WAL_HEADER_BYTES = 32;
const FRAME_HEADER_BYTES = 24;
const SALT_AT = 16;
const SALT_BYTES = 4;

export function applyWal(db: Uint8Array, wal: Uint8Array | null): Uint8Array {
  if (!wal || wal.length < WAL_HEADER_BYTES) {
    return db;
  }
  const view = new DataView(wal.buffer, wal.byteOffset, wal.byteLength);
  if (!WAL_MAGICS.includes(view.getUint32(0))) {
    return db;
  }
  const pageSize = view.getUint32(8);
  const salt = [view.getUint32(SALT_AT), view.getUint32(SALT_AT + SALT_BYTES)];
  const frameBytes = FRAME_HEADER_BYTES + pageSize;
  const pending = new Map<number, number>();
  const committed = new Map<number, number>();
  let pages = 0;
  for (let at = WAL_HEADER_BYTES; at + frameBytes <= wal.length; at += frameBytes) {
    if (view.getUint32(at + 8) !== salt[0] || view.getUint32(at + 12) !== salt[1]) {
      break;
    }
    pending.set(view.getUint32(at), at + FRAME_HEADER_BYTES);
    const size = view.getUint32(at + 4);
    if (size !== 0) {
      pending.forEach((offset, page) => committed.set(page, offset));
      pending.clear();
      pages = size;
    }
  }
  if (committed.size === 0) {
    return db;
  }
  const merged = new Uint8Array(Math.max(db.length, pages * pageSize));
  merged.set(db);
  committed.forEach((offset, page) => merged.set(wal.subarray(offset, offset + pageSize), (page - 1) * pageSize));

  return merged;
}
