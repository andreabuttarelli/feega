import { describe, expect, it } from 'vitest';
import { imageDownload } from './figma-download';

const PNG = Buffer.from('89504e470d0a1a0a0000000d', 'hex');
const JPEG = Buffer.from('ffd8ffe000104a464946', 'hex');
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBPVP8 ')]);

const serving = (body: Buffer | null, status = 200): typeof fetch => async () => new Response(body ? new Uint8Array(body) : null, { status });

describe('imageDownload', () => {
  it('keeps the bytes and names the format by what they are, not by what the link says', async () => {
    expect(await imageDownload({ fetch: serving(PNG), trusted: null })('https://s3.figma.test/a.jpg')).toEqual({ ok: true, bytes: PNG, extension: 'png' });
    expect(await imageDownload({ fetch: serving(JPEG), trusted: null })('https://s3.figma.test/a')).toMatchObject({ ok: true, extension: 'jpg' });
    expect(await imageDownload({ fetch: serving(WEBP), trusted: null })('https://s3.figma.test/a')).toMatchObject({ ok: true, extension: 'webp' });
  });

  it('refuses something that is not a raster image, so an SVG or a page is never written', async () => {
    const out = await imageDownload({ fetch: serving(Buffer.from('<svg onload="x()"/>')), trusted: null })('https://s3.figma.test/a');

    expect(out).toEqual({ ok: false, reason: 'Not a PNG, JPEG, GIF or WebP image' });
  });

  it('says what Figma answered', async () => {
    expect(await imageDownload({ fetch: serving(null, 403), trusted: null })('https://s3.figma.test/a')).toEqual({ ok: false, reason: 'Figma answered 403' });
  });

  it('refuses plain http, except from the Feega address of a local setup', async () => {
    const download = imageDownload({ fetch: serving(PNG), trusted: 'http://127.0.0.1:5491' });

    expect(await download('http://evil.test/a.png')).toEqual({ ok: false, reason: 'The link is not https' });
    expect(await download('http://127.0.0.1:5000/a.png')).toEqual({ ok: false, reason: 'The link is not https' });
    expect(await download('http://127.0.0.1:5491/a.png')).toMatchObject({ ok: true });
  });

  it('refuses a link that is not a link, and an image over the size limit', async () => {
    expect(await imageDownload({ fetch: serving(PNG), trusted: null })('not a url')).toEqual({ ok: false, reason: 'The link is not https' });
    expect(await imageDownload({ fetch: serving(Buffer.alloc(11 * 1024 * 1024, 1)), trusted: null })('https://s3.figma.test/a')).toEqual({ ok: false, reason: 'Larger than 10 MB' });
  });

  it('says when the request fails', async () => {
    const down: typeof fetch = async () => {
      throw new Error('socket hang up');
    };

    expect(await imageDownload({ fetch: down, trusted: null })('https://s3.figma.test/a')).toEqual({ ok: false, reason: 'Figma could not be reached' });
  });
});
