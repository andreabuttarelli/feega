export type Value = string | number | bigint | Buffer | null;

export type TableRow = Record<string, Value>;

const HEADER_BYTES = 100;
const SCHEMA_ROOT = 1;
const LEAF_TABLE = 0x0d;
const INTERIOR_TABLE = 0x05;
const MAX_PAGE_SIZE = 65536;
const OVERFLOW_POINTER_BYTES = 4;
const LEAF_MARGIN = 35;
const OVERFLOW_MARGIN = 12;
const MIN_FRACTION = 32 / 255;
const MIN_OVERFLOW_OFFSET = 23;
const VARINT_MAX_BYTES = 9;
const BYTE_BITS = 8;
const LOW_SEVEN = 0x7f;
const HIGH_BIT = 0x80;
const FIXED_WIDTHS: Record<number, number> = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 6, 6: 8 };
const FLOAT_TYPE = 7;
const ZERO_TYPE = 8;
const ONE_TYPE = 9;
const FIRST_VARIABLE_TYPE = 12;
const COLUMN_STOPS = /^(primary|unique|foreign|check|constraint)\b/i;
const QUOTES = /^["'`[]|["'`\]]$/g;

class Reader {
  readonly pageSize: number;
  readonly usable: number;
  private readonly view: DataView;

  constructor(readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const declared = this.view.getUint16(16);
    this.pageSize = declared === 1 ? MAX_PAGE_SIZE : declared;
    this.usable = this.pageSize - bytes[20];
  }

  pageStart(page: number): number {
    return (page - 1) * this.pageSize;
  }

  u8(at: number): number {
    return this.bytes[at];
  }

  u16(at: number): number {
    return this.view.getUint16(at);
  }

  u32(at: number): number {
    return this.view.getUint32(at);
  }

  slice(from: number, to: number): Buffer {
    return Buffer.from(this.bytes.subarray(from, to));
  }
}

function varintAt(bytes: Uint8Array, at: number): { value: number; size: number } {
  let value = 0;
  for (let i = 0; i < VARINT_MAX_BYTES - 1; i++) {
    const byte = bytes[at + i];
    value = value * HIGH_BIT + (byte & LOW_SEVEN);
    if (!(byte & HIGH_BIT)) {
      return { value, size: i + 1 };
    }
  }

  return { value: value * 2 ** BYTE_BITS + bytes[at + VARINT_MAX_BYTES - 1], size: VARINT_MAX_BYTES };
}

function localSize(total: number, usable: number): number {
  const max = usable - LEAF_MARGIN;
  if (total <= max) {
    return total;
  }
  const min = Math.floor((usable - OVERFLOW_MARGIN) * MIN_FRACTION) - MIN_OVERFLOW_OFFSET;
  const spill = min + ((total - min) % (usable - OVERFLOW_POINTER_BYTES));

  return spill <= max ? spill : min;
}

function payloadOf(reader: Reader, at: number, total: number): Buffer {
  const local = localSize(total, reader.usable);
  const parts = [reader.slice(at, at + local)];
  let next = local < total ? reader.u32(at + local) : 0;
  let have = local;
  while (next !== 0 && have < total) {
    const start = reader.pageStart(next);
    const take = Math.min(total - have, reader.usable - OVERFLOW_POINTER_BYTES);
    parts.push(reader.slice(start + OVERFLOW_POINTER_BYTES, start + OVERFLOW_POINTER_BYTES + take));
    have += take;
    next = reader.u32(start);
  }

  return Buffer.concat(parts);
}

function valueOf(type: number, body: Buffer): Value {
  if (type === 0) {
    return null;
  }
  if (type === ZERO_TYPE || type === ONE_TYPE) {
    return type - ZERO_TYPE;
  }
  if (type === FLOAT_TYPE) {
    return body.readDoubleBE(0);
  }
  if (type in FIXED_WIDTHS) {
    return body.length > 6 ? Number(body.readBigInt64BE(0)) : body.readIntBE(0, body.length);
  }

  return type % 2 === 0 ? body : body.toString('utf8');
}

function widthOf(type: number): number {
  if (type in FIXED_WIDTHS) {
    return FIXED_WIDTHS[type];
  }
  if (type < FIRST_VARIABLE_TYPE) {
    return type === FLOAT_TYPE ? 8 : 0;
  }

  return type % 2 === 0 ? (type - FIRST_VARIABLE_TYPE) / 2 : (type - FIRST_VARIABLE_TYPE - 1) / 2;
}

function record(payload: Buffer): Value[] {
  const header = varintAt(payload, 0);
  const types: number[] = [];
  for (let at = header.size; at < header.value; ) {
    const { value, size } = varintAt(payload, at);
    types.push(value);
    at += size;
  }
  let at = header.value;

  return types.map((type) => {
    const width = widthOf(type);
    const body = payload.subarray(at, at + width);
    at += width;

    return valueOf(type, Buffer.from(body));
  });
}

function leafRows(reader: Reader, page: number, out: Value[][]): void {
  const start = reader.pageStart(page);
  const base = page === SCHEMA_ROOT ? start + HEADER_BYTES : start;
  const kind = reader.u8(base);
  const cells = reader.u16(base + 3);
  if (kind === INTERIOR_TABLE) {
    const pointers = base + 12;
    for (let i = 0; i < cells; i++) {
      leafRows(reader, reader.u32(start + reader.u16(pointers + i * 2)), out);
    }
    leafRows(reader, reader.u32(base + 8), out);
    return;
  }
  if (kind !== LEAF_TABLE) {
    return;
  }
  for (let i = 0; i < cells; i++) {
    const cell = start + reader.u16(base + 8 + i * 2);
    const total = varintAt(reader.bytes, cell);
    const rowid = varintAt(reader.bytes, cell + total.size);
    out.push(record(payloadOf(reader, cell + total.size + rowid.size, total.value)));
  }
}

function columnsOf(sql: string): string[] {
  const body = sql.slice(sql.indexOf('(') + 1, sql.lastIndexOf(')'));
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of body) {
    depth += char === '(' ? 1 : char === ')' ? -1 : 0;
    if (char === ',' && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  parts.push(current);

  return parts.map((part) => part.trim()).filter((part) => !COLUMN_STOPS.test(part)).map((part) => part.split(/\s+/)[0].replace(QUOTES, ''));
}

export function tableRows(db: Uint8Array, table: string): TableRow[] {
  const reader = new Reader(db);
  const schema: Value[][] = [];
  leafRows(reader, SCHEMA_ROOT, schema);
  const entry = schema.find((row) => row[0] === 'table' && row[1] === table);
  if (!entry) {
    return [];
  }
  const names = columnsOf(String(entry[4]));
  const rows: Value[][] = [];
  leafRows(reader, Number(entry[3]), rows);

  return rows.map((row) => Object.fromEntries(names.map((name, i) => [name, row[i] ?? null])));
}
