import { describe, expect, it } from 'vitest';
import { AVATAR_MAX_BYTES, AvatarFault, readAvatar } from './avatar-file';

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const WEBP = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50];

const fileOf = (head: number[], size = 64, name = 'a.bin') => new File([new Uint8Array([...head, ...new Array(Math.max(0, size - head.length)).fill(1)])], name);

describe('readAvatar', () => {
  it('accepts png, jpeg and webp by content', async () => {
    expect(await readAvatar(fileOf(PNG))).toMatchObject({ ok: true, mime: 'image/png', ext: 'png' });
    expect(await readAvatar(fileOf(JPEG))).toMatchObject({ ok: true, mime: 'image/jpeg', ext: 'jpg' });
    expect(await readAvatar(fileOf(WEBP))).toMatchObject({ ok: true, mime: 'image/webp', ext: 'webp' });
  });

  it('trusts the bytes, not the name or declared type', async () => {
    const disguised = new File([new Uint8Array([...'<svg onload=1>'].map((c) => c.charCodeAt(0)))], 'a.png', { type: 'image/png' });

    expect(await readAvatar(disguised)).toEqual({ ok: false, fault: AvatarFault.NotImage });
  });

  it('refuses a file over the cap', async () => {
    expect(await readAvatar(fileOf(PNG, AVATAR_MAX_BYTES + 1))).toEqual({ ok: false, fault: AvatarFault.TooLarge });
  });

  it('refuses an empty file and a non file', async () => {
    expect(await readAvatar(new File([], 'a.png'))).toEqual({ ok: false, fault: AvatarFault.Missing });
    expect(await readAvatar('nope')).toEqual({ ok: false, fault: AvatarFault.Missing });
  });
});
