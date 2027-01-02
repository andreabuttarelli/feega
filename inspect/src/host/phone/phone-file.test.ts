import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { chatAttachmentsDir } from '../chat-folder';
import { FileShape, PHONE_MESSAGE_BYTES, phoneFile, showable, type Shrink } from './phone-file';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const MEGABYTE = 1024 * 1024;

let root: string;
let attached: string;

const noShrink: Shrink = async () => null;

const ask = (path: string, shrink: Shrink = noShrink, line = 1) => phoneFile({ root, path, line, rid: 'r1' }, shrink);

beforeAll(() => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'phone-file-')));
  root = join(base, 'app');
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src', 'a.ts'), 'one\ntwo\nthree\n');
  writeFileSync(join(root, 'pic.png'), PNG);
  writeFileSync(join(root, 'big.png'), Buffer.concat([PNG, Buffer.alloc(2 * MEGABYTE, 2)]));
  writeFileSync(join(root, 'huge.png'), Buffer.concat([PNG, Buffer.alloc(30 * MEGABYTE, 2)]));
  writeFileSync(join(root, 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  writeFileSync(join(root, 'note.md'), '# Note\n\nhello\n');
  writeFileSync(join(root, 'page.html'), '<h1>hi</h1>');
  writeFileSync(join(root, 'long.txt'), 'x'.repeat(2 * MEGABYTE));
  writeFileSync(join(root, 'blob.bin'), Buffer.from([0, 1, 2, 3]));
  writeFileSync(join(root, 'fake.png'), 'this is not a picture');
  writeFileSync(join(root, '.env'), 'KEY=1');
  writeFileSync(join(root, 'cert.pem'), 'secret');
  writeFileSync(join(base, 'outside.txt'), 'outside');
  symlinkSync(join(base, 'outside.txt'), join(root, 'src', 'leak.txt'));
  symlinkSync(join(root, '.env'), join(root, 'src', 'innocent.txt'));
  attached = join(chatAttachmentsDir(root, 'c1'), 'uploaded.txt');
  mkdirSync(chatAttachmentsDir(root, 'c1'), { recursive: true });
  writeFileSync(attached, 'from chat');
});

describe('a file a phone asked for', () => {
  it('sends the text of a project file with the line asked', async () => {
    expect(await ask('src/a.ts', noShrink, 2)).toMatchObject({ ok: true, rid: 'r1', shape: FileShape.Text, text: 'one\ntwo\nthree\n', line: 2 });
  });

  it('accepts an absolute path inside the project', async () => {
    expect(await ask(join(root, 'src', 'a.ts'))).toMatchObject({ ok: true, path: 'src/a.ts' });
  });

  it('sends a small picture as it is', async () => {
    expect(await ask('pic.png')).toMatchObject({ ok: true, shape: FileShape.Picture, mime: 'image/png', data: PNG.toString('base64') });
  });

  it('sends a picture made smaller when it would not fit', async () => {
    const small = Buffer.alloc(1000, 7);
    const shrink: Shrink = async () => ({ mime: 'image/jpeg', data: small });

    expect(await ask('big.png', shrink)).toMatchObject({ ok: true, shape: FileShape.Picture, mime: 'image/jpeg', data: small.toString('base64') });
  });

  it('refuses a picture that cannot be made small enough', async () => {
    const stillBig: Shrink = async () => ({ mime: 'image/jpeg', data: Buffer.alloc(MEGABYTE) });

    expect(await ask('big.png', stillBig)).toMatchObject({ ok: false });
    expect(await ask('big.png', noShrink)).toMatchObject({ ok: false });
  });

  it('keeps every reply under the relay limit', async () => {
    const reply = await ask('src/a.ts');

    expect(JSON.stringify(reply).length).toBeLessThan(PHONE_MESSAGE_BYTES);
  });

  it('sends an SVG as text, never as a picture to decode', async () => {
    expect(await ask('logo.svg')).toMatchObject({ ok: true, shape: FileShape.Svg });
  });

  it('tells a note from a page from code', async () => {
    expect(await ask('note.md')).toMatchObject({ shape: FileShape.Note });
    expect(await ask('page.html')).toMatchObject({ shape: FileShape.Page });
  });
});

describe('a file a phone may not have', () => {
  it.each(['../outside.txt', 'src/../../outside.txt', '/etc/hosts'])('refuses %s', async (path) => {
    expect(await ask(path)).toMatchObject({ ok: false });
  });

  it('refuses a symlink that leaves the project', async () => {
    expect(await ask('src/leak.txt')).toMatchObject({ ok: false });
  });

  it('refuses a symlink that points at .env', async () => {
    expect(await ask('src/innocent.txt')).toMatchObject({ ok: false });
  });

  it.each(['.env', 'cert.pem'])('refuses %s', async (path) => {
    expect(await ask(path)).toMatchObject({ ok: false });
  });

  it('refuses a file over the size limit', async () => {
    expect(await ask('huge.png')).toMatchObject({ ok: false });
    expect(await ask('long.txt')).toMatchObject({ ok: false });
  });

  it('refuses a file of the wrong type', async () => {
    expect(await ask('blob.bin')).toMatchObject({ ok: false });
    expect(await ask('fake.png')).toMatchObject({ ok: false });
  });

  it('says a missing file and a folder are not files', async () => {
    expect(await ask('gone.png')).toMatchObject({ ok: false });
    expect(await ask('src')).toMatchObject({ ok: false });
  });

  it('says a file of the project that is gone is not there any more', async () => {
    expect(await ask('gone.png')).toMatchObject({ ok: false, reason: 'That file is not there any more.' });
    expect(await ask('src/gone.ts')).toMatchObject({ ok: false, reason: 'That file is not there any more.' });
  });

  it('keeps a private name private even when the file is not there', async () => {
    expect(await ask('.env.missing')).toMatchObject({ ok: false, private: true, reason: expect.stringContaining('private') });
  });

  it('says a path outside the project is not in the project', async () => {
    expect(await ask('../gone.png')).toMatchObject({ ok: false, reason: 'That file is not in the project.' });
  });

  it('gives a reason a person can read', async () => {
    const reply = await ask('.env');

    expect(reply.ok === false && reply.reason.length > 10).toBe(true);
  });
});

describe('a file the phone reads from a chat attachment', () => {
  it('sends the file of that chat', async () => {
    expect(await phoneFile({ root, attached: chatAttachmentsDir(root, 'c1'), path: attached, line: 1, rid: 'r1' }, noShrink)).toMatchObject({ ok: true, shape: FileShape.Text, text: 'from chat' });
  });

  it('refuses the same file from another chat, or without a chat', async () => {
    expect(await phoneFile({ root, attached: chatAttachmentsDir(root, 'c2'), path: attached, line: 1, rid: 'r1' }, noShrink)).toMatchObject({ ok: false });
    expect(await phoneFile({ root, path: attached, line: 1, rid: 'r1' }, noShrink)).toMatchObject({ ok: false });
    expect(await phoneFile({ root, attached: chatAttachmentsDir(root, 'c1'), path: '/etc/hosts', line: 1, rid: 'r1' }, noShrink)).toMatchObject({ ok: false });
  });

  it('shows it on the computer only for its chat', async () => {
    expect(await showable(root, attached, chatAttachmentsDir(root, 'c1'))).toBe(attached);
    expect(await showable(root, attached, chatAttachmentsDir(root, 'c2'))).toBeNull();
    expect(await showable(root, attached)).toBeNull();
  });
});

describe('a file the phone asks to show on the computer', () => {
  it('names a project file by its relative path', async () => {
    expect(await showable(root, join(root, 'src', 'a.ts'))).toBe('src/a.ts');
  });

  it.each(['../outside.txt', '/etc/hosts', '.env', 'cert.pem', 'src/leak.txt', 'src/innocent.txt', 'gone.txt'])('refuses %s', async (path) => {
    expect(await showable(root, path)).toBeNull();
  });
});
