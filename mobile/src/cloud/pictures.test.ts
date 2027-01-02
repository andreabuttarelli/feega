import { describe, expect, it } from 'vitest';
import type { Api } from '../transport/relay';
import { NO_SERVER, PICTURE_REFUSED, PictureStatus, PictureSupport, TAKES_TEXT_ONLY, decodeBase64, downloadPicture, encodeBase64, loadPicturesFor, pictureSupport, uploadPicture, type CloudFetch } from './pictures';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const PICTURE = { mimeType: 'image/png', data: encodeBase64(PNG) };
const API = { base: 'https://oh.feega.app', token: 'tok' };
const PROJECT = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

const reply = (status: number, body: unknown, bytes = new ArrayBuffer(0), headers: Record<string, string> = {}) => ({
  ok: status === 200,
  status,
  json: async () => body,
  arrayBuffer: async () => bytes,
  headers: { get: (name: string) => headers[name] ?? null }
});

describe('cloud pictures on the phone', () => {
  it('uploads one picture as raw bytes and reads its id', async () => {
    const calls: { url: string; init: { method: string; headers: Record<string, string>; body?: Uint8Array } }[] = [];
    const send: CloudFetch = async (url, init) => {
      calls.push({ url, init });

      return reply(200, { id: 'pic-1', mimeType: 'image/png' });
    };

    const result = await uploadPicture(API, PROJECT, PICTURE, send);

    expect(result).toEqual({ status: PictureStatus.Ok, id: 'pic-1', mimeType: 'image/png' });
    expect(calls[0].url).toBe(`https://oh.feega.app/api/v1/cloud-pictures?project=${PROJECT}`);
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].init.headers.authorization).toBe('Bearer tok');
    expect(calls[0].init.headers['content-type']).toBe('image/png');
    expect([...(calls[0].init.body ?? [])]).toEqual([...PNG]);
  });

  it('says text only when pictures are not offered and keeps a clear error on refusal', async () => {
    const notOffered = await uploadPicture(API, PROJECT, PICTURE, async () => reply(404, { error: 'not_offered' }));
    const refused = await uploadPicture(API, PROJECT, PICTURE, async () => reply(400, { error: 'invalid_picture' }));
    const tooLarge = await uploadPicture(API, PROJECT, PICTURE, async () => reply(413, { error: 'too_large' }));

    expect(notOffered).toEqual({ status: PictureStatus.NotOffered });
    expect(TAKES_TEXT_ONLY).toBe('This chat takes text only.');
    expect(refused).toMatchObject({ status: PictureStatus.Failed });
    expect(tooLarge).toEqual({ status: PictureStatus.Failed, message: PICTURE_REFUSED });
  });

  it('fails a picture hand over without a server instead of dropping its pictures', async () => {
    await expect(loadPicturesFor(undefined, ['pic-1'])).rejects.toThrow(NO_SERVER);
    expect(await loadPicturesFor(undefined, [])).toEqual([]);
  });

  it('downloads a picture as a data payload', async () => {
    const result = await downloadPicture(API, 'pic-1', async () => reply(200, {}, PNG.buffer, { 'content-type': 'image/png' }));

    expect(result).toEqual(PICTURE);
    expect([...decodeBase64(result.data)]).toEqual([...PNG]);
  });

  it('asks whether the project takes pictures', async () => {
    const api = (status: number, body: Record<string, unknown>) => ({ base: 'https://oh.feega.app', token: 'tok', send: async () => new Response(JSON.stringify(body), { status }) }) as unknown as Api;

    expect(await pictureSupport(api(200, { pictures: true, ids: [] }), PROJECT)).toBe(PictureSupport.Yes);
    expect(await pictureSupport(api(404, { error: 'not_offered' }), PROJECT)).toBe(PictureSupport.TextOnly);
  });

  it('takes text only on a site that does not know pictures yet', async () => {
    const page = async () => new Response('<!doctype html>', { status: 404 });

    expect(await pictureSupport({ base: 'https://oh.feega.app', token: 'tok', send: page } as unknown as Api, PROJECT)).toBe(PictureSupport.TextOnly);
    expect(await uploadPicture(API, PROJECT, PICTURE, page as unknown as CloudFetch)).toEqual({ status: PictureStatus.NotOffered });
  });
});
