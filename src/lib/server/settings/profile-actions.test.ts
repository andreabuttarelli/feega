import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ updates: [] as Record<string, unknown>[], uploads: [] as { path: string; type: string | undefined }[], removed: [] as string[][], listed: [] as { name: string }[] }));

const db = {
  from: () => ({ update: (patch: Record<string, unknown>) => ({ eq: async () => (calls.updates.push(patch), { error: null }) }) }),
  storage: {
    from: () => ({
      upload: async (path: string, _bytes: unknown, options: { contentType?: string }) => (calls.uploads.push({ path, type: options.contentType }), { error: null }),
      getPublicUrl: (path: string) => ({ data: { publicUrl: `https://store.test/avatars/${path}` } }),
      list: async () => ({ data: calls.listed }),
      remove: async (paths: string[]) => (calls.removed.push(paths), { error: null })
    })
  }
};

const event = (form: FormData, user: { id: string } | null = { id: 'u1' }) =>
  ({ request: new Request('http://x', { method: 'POST', body: form }), locals: { supabase: db, safeGetSession: async () => ({ user }) } }) as never;

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
const formWith = (fields: Record<string, string | File>) => Object.entries(fields).reduce((form, [key, value]) => (form.set(key, value), form), new FormData());

const { updateProfile, uploadProfileAvatar, removeProfileAvatar } = await import('./profile-actions');

beforeEach(() => {
  calls.updates.length = calls.uploads.length = calls.removed.length = calls.listed.length = 0;
});

describe('updateProfile', () => {
  it('stores first and last name and the joined display name', async () => {
    const result = await updateProfile(event(formWith({ firstName: ' Ada ', lastName: 'Lovelace' })));

    expect(result).toEqual({ profileSaved: true });
    expect(calls.updates[0]).toMatchObject({ first_name: 'Ada', last_name: 'Lovelace', name: 'Ada Lovelace' });
  });

  it('clears the names when both are blank', async () => {
    await updateProfile(event(formWith({ firstName: ' ', lastName: '' })));

    expect(calls.updates[0]).toMatchObject({ first_name: null, last_name: null, name: null });
  });

  it('refuses a signed out caller', async () => {
    expect(await updateProfile(event(formWith({ firstName: 'A' }), null))).toMatchObject({ status: 401 });
    expect(calls.updates).toHaveLength(0);
  });
});

describe('uploadProfileAvatar', () => {
  it('stores the picture under the user folder and keeps its url on the profile', async () => {
    const result = await uploadProfileAvatar(event(formWith({ avatar: new File([PNG], 'me.png') })));

    expect(result).toEqual({ avatarUploaded: true });
    expect(calls.uploads[0].path).toMatch(/^u1\/avatar-.+\.png$/);
    expect(calls.uploads[0].type).toBe('image/png');
    expect(calls.updates[0]).toMatchObject({ avatar_upload_url: `https://store.test/avatars/${calls.uploads[0].path}` });
  });

  it('deletes the user earlier pictures but not the new one', async () => {
    calls.listed.push({ name: 'old.png' });

    await uploadProfileAvatar(event(formWith({ avatar: new File([PNG], 'me.png') })));

    expect(calls.removed).toEqual([['u1/old.png']]);
  });

  it('refuses what is not a png, jpeg or webp', async () => {
    const result = await uploadProfileAvatar(event(formWith({ avatar: new File(['<svg/>'], 'me.svg') })));

    expect(result).toMatchObject({ status: 400, data: { error: 'not_image' } });
    expect(calls.uploads).toHaveLength(0);
  });
});

describe('removeProfileAvatar', () => {
  it('clears the uploaded picture and its files so the provider one shows again', async () => {
    calls.listed.push({ name: 'a.png' });

    expect(await removeProfileAvatar(event(new FormData()))).toEqual({ avatarRemoved: true });
    expect(calls.updates[0]).toMatchObject({ avatar_upload_url: null });
    expect(calls.removed).toEqual([['u1/a.png']]);
  });
});
