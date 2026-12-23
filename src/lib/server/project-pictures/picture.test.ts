import { describe, expect, it, vi } from 'vitest';
import { MAX_BYTES, parsePicture, pictureUrls, savePicture, setPictureOff, PictureRefusal } from './picture';

const ORG = 'org-1';
const PROJECT = '11111111-1111-4111-8111-111111111111';

const request = (bytes: number, headers: Record<string, string> = {}) =>
  new Request('https://oh.feega.app', { method: 'POST', headers: { 'content-type': 'image/webp', 'x-picture-kind': 'page', 'x-picture-hash': 'abc123', ...headers }, body: new Uint8Array(bytes) });

describe('parsePicture', () => {
  it('takes a small webp with its kind and hash', async () => {
    const parsed = await parsePicture(request(1000));

    expect(parsed).toMatchObject({ mime: 'image/webp', kind: 'page', hash: 'abc123' });
  });

  it('refuses a picture over the size limit', async () => {
    expect(await parsePicture(request(MAX_BYTES + 1))).toBe(PictureRefusal.TooBig);
  });

  it('refuses a type that is not jpeg or webp', async () => {
    expect(await parsePicture(request(10, { 'content-type': 'image/png' }))).toBe(PictureRefusal.BadType);
  });

  it('refuses an unknown kind', async () => {
    expect(await parsePicture(request(10, { 'x-picture-kind': 'video' }))).toBe(PictureRefusal.BadKind);
  });
});

function fakeSupabase(over: { upload?: unknown; rowOff?: boolean; signed?: unknown } = {}) {
  const upload = vi.fn(async () => over.upload ?? { error: null });
  const update = vi.fn(() => ({ eq: () => ({ eq: async () => ({ error: null }) }) }));
  const select = () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { picture_off: over.rowOff ?? false } }) }) }) });
  const createSignedUrls = vi.fn(async () => over.signed ?? { data: [], error: null });
  const supabase = { from: () => ({ select, update }), storage: { from: () => ({ upload, createSignedUrls }) } };

  return { supabase: supabase as never, upload, update, createSignedUrls };
}

const picture = { bytes: new Uint8Array(10), mime: 'image/webp', kind: 'page', hash: 'abc' } as never;

describe('savePicture', () => {
  it('stores the picture under the team and project', async () => {
    const { supabase, upload } = fakeSupabase();

    await savePicture(supabase, ORG, PROJECT, picture);

    expect(upload).toHaveBeenCalledWith(`${ORG}/${PROJECT}.webp`, expect.anything(), expect.objectContaining({ upsert: true, contentType: 'image/webp' }));
  });

  it('keeps nothing when the project switched pictures off', async () => {
    const { supabase, upload } = fakeSupabase({ rowOff: true });

    expect(await savePicture(supabase, ORG, PROJECT, picture)).toBe(PictureRefusal.Off);
    expect(upload).not.toHaveBeenCalled();
  });

  it('stays quiet when storage is not set up yet', async () => {
    const { supabase } = fakeSupabase({ upload: { error: { message: 'Bucket not found' } } });

    expect(await savePicture(supabase, ORG, PROJECT, picture)).toBe(PictureRefusal.NotReady);
  });
});

describe('setPictureOff', () => {
  it('writes the switch on the project', async () => {
    const { supabase, update } = fakeSupabase();

    await setPictureOff(supabase, ORG, PROJECT, true);

    expect(update).toHaveBeenCalledWith({ picture_off: true });
  });
});

describe('pictureUrls', () => {
  it('signs a link for each project that has a picture', async () => {
    const { supabase, createSignedUrls } = fakeSupabase({ signed: { data: [{ path: `${ORG}/${PROJECT}.webp`, signedUrl: 'https://x/signed' }], error: null } });

    const urls = await pictureUrls(supabase, [{ id: PROJECT, orgId: ORG, kind: 'page', at: '2026-12-27T00:00:00Z', off: false }]);

    expect(createSignedUrls).toHaveBeenCalledWith([`${ORG}/${PROJECT}.webp`, `${ORG}/${PROJECT}.jpg`],expect.any(Number));
    expect(urls.get(PROJECT)).toEqual({ url: 'https://x/signed', kind: 'page' });
  });

  it('skips projects without a picture or switched off', async () => {
    const { supabase, createSignedUrls } = fakeSupabase();

    const urls = await pictureUrls(supabase, [
      { id: 'a', orgId: ORG, kind: null, at: null, off: false },
      { id: 'b', orgId: ORG, kind: 'board', at: 'x', off: true }
    ]);

    expect(createSignedUrls).not.toHaveBeenCalled();
    expect(urls.size).toBe(0);
  });

  it('gives no pictures instead of an error when signing fails', async () => {
    const { supabase } = fakeSupabase({ signed: { data: null, error: { message: 'Bucket not found' } } });

    const urls = await pictureUrls(supabase, [{ id: PROJECT, orgId: ORG, kind: 'page', at: 'x', off: false }]);

    expect(urls.size).toBe(0);
  });
});
