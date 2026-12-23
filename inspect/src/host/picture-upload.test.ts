import { describe, expect, it, vi } from 'vitest';
import { MIN_GAP_MS, PictureOutcome, pictureUploader, type PicturePayload } from './picture-upload';

const picture: PicturePayload = { data: 'AAAA', mime: 'image/webp', kind: 'page', hash: 'h1' };

function setup(over: { id?: string | null; signedIn?: boolean } = {}) {
  let at = 1_000_000;
  const upload = vi.fn(async () => undefined);
  const saveLocal = vi.fn(async () => undefined);
  const send = pictureUploader({
    projectId: () => (over.id === undefined ? 'p1' : over.id),
    signedIn: async () => over.signedIn ?? true,
    upload,
    saveLocal,
    now: () => at
  });

  return { send, upload, saveLocal, wait: (ms: number) => void (at += ms) };
}

describe('pictureUploader', () => {
  it('uploads a picture for a project in a team', async () => {
    const { send, upload } = setup();

    expect(await send(picture)).toBe(PictureOutcome.Uploaded);
    expect(upload).toHaveBeenCalledWith('p1', picture);
  });

  it('does nothing when signed out, and keeps it on this computer', async () => {
    const { send, upload, saveLocal } = setup({ signedIn: false });

    expect(await send(picture)).toBe(PictureOutcome.Local);
    expect(upload).not.toHaveBeenCalled();
    expect(saveLocal).toHaveBeenCalledWith(picture);
  });

  it('keeps it on this computer when the project is not in a team', async () => {
    const { send, upload, saveLocal } = setup({ id: null });

    expect(await send(picture)).toBe(PictureOutcome.Local);
    expect(upload).not.toHaveBeenCalled();
    expect(saveLocal).toHaveBeenCalled();
  });

  it('sends at most one picture every few minutes', async () => {
    const { send, upload, wait } = setup();

    await send(picture);
    wait(MIN_GAP_MS - 1);

    expect(await send({ ...picture, hash: 'h2' })).toBe(PictureOutcome.TooSoon);

    wait(2);

    expect(await send({ ...picture, hash: 'h2' })).toBe(PictureOutcome.Uploaded);
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it('skips a picture that looks the same as the last one', async () => {
    const { send, upload, wait } = setup();

    await send(picture);
    wait(MIN_GAP_MS + 1);

    expect(await send(picture)).toBe(PictureOutcome.Same);
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('never throws when the upload fails', async () => {
    const { send, upload } = setup();
    upload.mockRejectedValueOnce(new Error('offline'));

    expect(await send(picture)).toBe(PictureOutcome.Failed);
  });
});
