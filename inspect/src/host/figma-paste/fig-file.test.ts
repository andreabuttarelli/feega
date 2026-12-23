import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { figmaMessage } from './clipboard';
import { figFileImages, figFileMessage, MAX_FILE_BYTES } from './fig-file';

const html = readFileSync(new URL('./dashboard.fixture.html', import.meta.url), 'utf8');
const archive = Buffer.from(html.match(/\(figma\)([A-Za-z0-9+/=]+)\(\/figma\)/)![1]!, 'base64');

type Entry = { name: string; data: Buffer; method?: number; claimed?: number };

function zip(entries: Entry[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const { name, data, method = 8, claimed } of entries) {
    const body = method === 8 ? deflateRawSync(data) : data;
    const label = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(claimed ?? data.length, 22);
    local.writeUInt16LE(label.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(claimed ?? data.length, 24);
    central.writeUInt16LE(label.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, label, body);
    centrals.push(central, label);
    offset += local.length + label.length + body.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([...locals, directory, end]);
}

describe('a saved .fig file', () => {
  const direct = figmaMessage(html)!;

  it('holds the same design as a copy, inside a zip', () => {
    const message = figFileMessage(zip([{ name: 'meta.json', data: Buffer.from('{}') }, { name: 'canvas.fig', data: archive }]))!;

    expect(message.nodes).toHaveLength(direct.nodes.length);
    expect(message.blobs).toHaveLength(direct.blobs.length);
  });

  it('also reads a file that is the bare archive', () => {
    expect(figFileMessage(archive)!.nodes).toHaveLength(direct.nodes.length);
  });

  it('reads an entry that is stored, not deflated', () => {
    expect(figFileMessage(zip([{ name: 'canvas.fig', data: archive, method: 0 }]))!.nodes).toHaveLength(direct.nodes.length);
  });

  it('is not a file when it is not a zip or an archive', () => {
    expect(figFileMessage(Buffer.from('not a fig file'))).toBeNull();
    expect(figFileMessage(zip([{ name: 'other.txt', data: Buffer.from('x') }]))).toBeNull();
    expect(figFileMessage(archive.subarray(0, 200))).toBeNull();
  });

  it('refuses a file larger than the limit', () => {
    expect(figFileMessage(Buffer.alloc(MAX_FILE_BYTES + 1))).toBeNull();
  });

  it('refuses an entry that unpacks far beyond what it claims', () => {
    const bomb = zip([{ name: 'canvas.fig', data: Buffer.alloc(MAX_FILE_BYTES * 2), claimed: 100 }]);

    expect(figFileMessage(bomb)).toBeNull();
  });
});

describe('the pictures inside a .fig file', () => {
  const HEX = '0102030405060708090a0b0c0d0e0f1011121314';
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

  it('are the entries under images, named by their hash', () => {
    const file = zip([{ name: 'canvas.fig', data: archive }, { name: `images/${HEX}`, data: PNG }, { name: 'images/not-a-hash!', data: PNG }, { name: 'meta.json', data: Buffer.from('{}') }]);

    expect([...figFileImages(file).keys()]).toEqual([HEX]);
    expect(figFileImages(file).get(HEX)).toEqual(PNG);
  });

  it('are none in a bare archive or in something that is not a file', () => {
    expect(figFileImages(archive).size).toBe(0);
    expect(figFileImages(Buffer.from('nope')).size).toBe(0);
  });

  it('stop at the size limit', () => {
    const big = Buffer.alloc(MAX_FILE_BYTES / 2 + 1, 1);
    const file = zip([{ name: `images/${HEX}`, data: big }, { name: 'images/aa', data: big }]);

    expect(figFileImages(file).size).toBe(1);
  });
});
