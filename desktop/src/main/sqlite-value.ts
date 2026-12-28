enum Page {
  InteriorTable = 5,
  LeafTable = 13
}

type Cell = Buffer | number | null;

const DB_HEADER_BYTES = 100;
const PAGE_SIZE_AT = 16;
const RESERVED_AT = 20;
const LARGEST_PAGE = 65_536;
const INTERIOR_HEADER_BYTES = 12;
const LEAF_HEADER_BYTES = 8;
const POINTER_BYTES = 4;
const INTEGER_BYTES = [0, 1, 2, 3, 4, 6];
const FIRST_BLOB_TYPE = 12;
const ZERO_TYPE = 8;
const ONE_TYPE = 9;
const SCHEMA_PAGE = 1;

function varint(data: Buffer, from: number): [number, number] {
  let value = 0;
  let at = from;
  for (let read = 0; read < 8; read += 1) {
    const byte = data[at++];
    value = value * 128 + (byte & 127);
    if (byte < 128) {
      return [value, at];
    }
  }

  return [value * 256 + data[at], at + 1];
}

function record(payload: Buffer): Cell[] {
  const [headerBytes, firstType] = varint(payload, 0);
  const cells: Cell[] = [];
  let typeAt = firstType;
  let at = headerBytes;
  while (typeAt < headerBytes) {
    const [type, next] = varint(payload, typeAt);
    typeAt = next;
    const size = type >= FIRST_BLOB_TYPE ? Math.floor((type - FIRST_BLOB_TYPE) / 2) : (INTEGER_BYTES[type] ?? 0);
    const bytes = payload.subarray(at, at + size);
    at += size;
    cells.push(type >= FIRST_BLOB_TYPE ? bytes : size ? bytes.readIntBE(0, size) : type === ONE_TYPE ? 1 : type === ZERO_TYPE ? 0 : null);
  }

  return cells;
}

function database(file: Buffer) {
  const pageSize = file.readUInt16BE(PAGE_SIZE_AT) === 1 ? LARGEST_PAGE : file.readUInt16BE(PAGE_SIZE_AT);
  const usable = pageSize - file[RESERVED_AT];
  const largestLocal = usable - 35;
  const smallestLocal = Math.floor(((usable - 12) * 32) / 255) - 23;

  const pageStart = (page: number) => (page - 1) * pageSize;

  const payloadAt = (from: number, size: number): Buffer => {
    if (size <= largestLocal) {
      return file.subarray(from, from + size);
    }
    const spill = smallestLocal + ((size - smallestLocal) % (usable - POINTER_BYTES));
    const local = spill <= largestLocal ? spill : smallestLocal;
    const parts = [file.subarray(from, from + local)];
    let left = size - local;
    let next = file.readUInt32BE(from + local);
    while (left > 0 && next > 0) {
      const start = pageStart(next);
      const part = file.subarray(start + POINTER_BYTES, start + POINTER_BYTES + Math.min(left, usable - POINTER_BYTES));
      parts.push(part);
      left -= part.length;
      next = file.readUInt32BE(start);
    }

    return Buffer.concat(parts);
  };

  function* rows(page: number, seen = new Set<number>()): Generator<Cell[]> {
    if (seen.has(page)) {
      return;
    }
    seen.add(page);
    const start = pageStart(page);
    const header = start + (page === SCHEMA_PAGE ? DB_HEADER_BYTES : 0);
    const kind = file[header];
    const pointers = header + (kind === Page.InteriorTable ? INTERIOR_HEADER_BYTES : LEAF_HEADER_BYTES);
    const count = file.readUInt16BE(header + 3);
    for (let index = 0; index < count; index += 1) {
      const cell = start + file.readUInt16BE(pointers + index * 2);
      if (kind === Page.InteriorTable) {
        yield* rows(file.readUInt32BE(cell), seen);
        continue;
      }
      const [size, rowAt] = varint(file, cell);
      const [, from] = varint(file, rowAt);
      yield record(payloadAt(from, size));
    }
    if (kind === Page.InteriorTable) {
      yield* rows(file.readUInt32BE(header + LEAF_HEADER_BYTES), seen);
    }
  }

  return { rows };
}

export function sqliteValue(file: Buffer, table: string, key: string): string | null {
  const { rows } = database(file);
  for (const [type, name, , root] of rows(SCHEMA_PAGE)) {
    if (String(type) !== 'table' || String(name) !== table) {
      continue;
    }
    for (const [found, value] of rows(root as number)) {
      if (String(found) === key) {
        return String(value);
      }
    }
  }

  return null;
}
