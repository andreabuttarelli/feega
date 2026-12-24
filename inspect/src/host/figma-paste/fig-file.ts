import { inflateRawSync } from 'node:zlib';
import { messageOfArchive, type FigmaMessage } from './clipboard';

export const MAX_FILE_BYTES = 64 * 1024 * 1024;

const MAX_ENTRIES = 4096;
const IMAGE_FOLDER = 'images/';
const HASH_NAME = /^[0-9a-f]{40}$/i;
const CANVAS_ENTRY = 'canvas.fig';
const ARCHIVE_HEADER = 'fig-kiwi';
const END_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const END_BYTES = 22;
const CENTRAL_BYTES = 46;
const LOCAL_BYTES = 30;
const MAX_COMMENT_BYTES = 0xffff;

enum Method {
  Stored = 0,
  Deflated = 8
}

type Entry = { name: string; method: number; packed: number; offset: number };

function directoryOf(file: Buffer): Entry[] | null {
  const from = Math.max(0, file.length - END_BYTES - MAX_COMMENT_BYTES);
  let end = file.length - END_BYTES;
  while (end >= from && file.readUInt32LE(end) !== END_SIGNATURE) {
    end--;
  }
  if (end < from) {
    return null;
  }
  const count = Math.min(file.readUInt16LE(end + 10), MAX_ENTRIES);
  const entries: Entry[] = [];
  let at = file.readUInt32LE(end + 16);
  for (let index = 0; index < count && at + CENTRAL_BYTES <= file.length; index++) {
    if (file.readUInt32LE(at) !== CENTRAL_SIGNATURE) {
      return null;
    }
    const nameLength = file.readUInt16LE(at + 28);
    const rest = nameLength + file.readUInt16LE(at + 30) + file.readUInt16LE(at + 32);
    entries.push({ name: file.subarray(at + CENTRAL_BYTES, at + CENTRAL_BYTES + nameLength).toString('utf8'), method: file.readUInt16LE(at + 10), packed: file.readUInt32LE(at + 20), offset: file.readUInt32LE(at + 42) });
    at += CENTRAL_BYTES + rest;
  }

  return entries;
}

function unzipped(file: Buffer, entry: Entry): Buffer | null {
  if (entry.offset + LOCAL_BYTES > file.length || file.readUInt32LE(entry.offset) !== LOCAL_SIGNATURE) {
    return null;
  }
  const start = entry.offset + LOCAL_BYTES + file.readUInt16LE(entry.offset + 26) + file.readUInt16LE(entry.offset + 28);
  const body = file.subarray(start, start + entry.packed);
  if (entry.method === Method.Stored) {
    return body;
  }

  return entry.method === Method.Deflated ? inflateRawSync(body, { maxOutputLength: MAX_FILE_BYTES }) : null;
}

export function figFileMessage(file: Buffer): FigmaMessage | null {
  if (file.length > MAX_FILE_BYTES || file.length < END_BYTES) {
    return null;
  }
  if (file.subarray(0, ARCHIVE_HEADER.length).toString('latin1') === ARCHIVE_HEADER) {
    return messageOfArchive(file, {});
  }
  try {
    const canvas = directoryOf(file)?.find((entry) => entry.name === CANVAS_ENTRY);
    const archive = canvas ? unzipped(file, canvas) : null;

    return archive ? messageOfArchive(archive, {}) : null;
  } catch {
    return null;
  }
}

export function figFileImages(file: Buffer): Map<string, Buffer> {
  const found = new Map<string, Buffer>();
  if (file.length > MAX_FILE_BYTES || file.length < END_BYTES || file.subarray(0, ARCHIVE_HEADER.length).toString('latin1') === ARCHIVE_HEADER) {
    return found;
  }
  let total = 0;
  try {
    for (const entry of directoryOf(file) ?? []) {
      const hash = entry.name.startsWith(IMAGE_FOLDER) ? entry.name.slice(IMAGE_FOLDER.length) : '';
      const bytes = HASH_NAME.test(hash) ? unzipped(file, entry) : null;
      if (!bytes || total + bytes.length > MAX_FILE_BYTES) {
        continue;
      }
      total += bytes.length;
      found.set(hash.toLowerCase(), bytes);
    }
  } catch {
    return found;
  }

  return found;
}
