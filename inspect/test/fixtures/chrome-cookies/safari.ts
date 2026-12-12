export type SafariRow = { host: string; name: string; value: string; path?: string; expiresUnix?: number };

const SAFARI_EPOCH_OFFSET_SECONDS = 978307200;
const COOKIE_HEADER_BYTES = 56;
const NEVER = 4_000_000_000;

function cookie(row: SafariRow): Buffer {
  const strings = [row.host, row.name, row.path ?? '/', row.value].map((text) => Buffer.from(`${text}\0`));
  const offsets: number[] = [];
  let at = COOKIE_HEADER_BYTES;
  strings.forEach((text) => (offsets.push(at), (at += text.length)));
  const head = Buffer.alloc(COOKIE_HEADER_BYTES);
  head.writeUInt32LE(at, 0);
  head.writeUInt32LE(0, 4);
  head.writeUInt32LE(0, 8);
  head.writeUInt32LE(0, 12);
  head.writeUInt32LE(offsets[0], 16);
  head.writeUInt32LE(offsets[1], 20);
  head.writeUInt32LE(offsets[2], 24);
  head.writeUInt32LE(offsets[3], 28);
  head.writeUInt32LE(0, 32);
  head.writeDoubleLE((row.expiresUnix ?? NEVER) - SAFARI_EPOCH_OFFSET_SECONDS, 44);

  return Buffer.concat([head, ...strings]);
}

function page(rows: SafariRow[]): Buffer {
  const cookies = rows.map(cookie);
  const tableBytes = 4 + 4 + rows.length * 4 + 4;
  const head = Buffer.alloc(tableBytes);
  head.writeUInt32BE(0x100, 0);
  head.writeUInt32LE(rows.length, 4);
  let at = tableBytes;
  cookies.forEach((bytes, i) => (head.writeUInt32LE(at, 8 + i * 4), (at += bytes.length)));

  return Buffer.concat([head, ...cookies]);
}

export function binaryCookies(pages: SafariRow[][]): Buffer {
  const built = pages.map(page);
  const head = Buffer.alloc(8 + built.length * 4);
  head.write('cook', 0);
  head.writeUInt32BE(built.length, 4);
  built.forEach((bytes, i) => head.writeUInt32BE(bytes.length, 8 + i * 4));

  return Buffer.concat([head, ...built, Buffer.alloc(8)]);
}
