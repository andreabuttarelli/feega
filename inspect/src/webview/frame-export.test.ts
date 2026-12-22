import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DESKTOP_PICTURE_LIMIT_MS, ExportEnd, exportPicture, framePicture } from './frame-export';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const never = () => new Promise<string | null>(() => undefined);

describe('the picture of a frame', () => {
  it('falls back to the page capture when the desktop one never answers', async () => {
    const fallback = vi.fn().mockResolvedValue('browser');
    const got = framePicture(never, fallback);
    await vi.advanceTimersByTimeAsync(DESKTOP_PICTURE_LIMIT_MS);

    expect(await got).toBe('browser');
  });

  it('falls back when the desktop one fails or returns nothing', async () => {
    expect(await framePicture(() => Promise.reject(new Error('gone')), async () => 'browser')).toBe('browser');
    expect(await framePicture(async () => null, async () => 'browser')).toBe('browser');
  });

  it('uses the desktop picture when it comes in time', async () => {
    const fallback = vi.fn();

    expect(await framePicture(async () => 'desktop', fallback)).toBe('desktop');
    expect(fallback).not.toHaveBeenCalled();
  });

  it('takes the page capture straight away outside the desktop app', async () => {
    expect(await framePicture(null, async () => 'browser')).toBe('browser');
  });
});

const steps = (over: Partial<Parameters<typeof exportPicture>[0]> = {}) => ({ name: 'a@1x.png', picture: async () => 'png', keep: async () => ({ file: '.feega/a.png', saved: null }), choose: null, ...over });

describe('an export ends in one plain outcome', () => {
  it('says why when there is no picture', async () => {
    expect(await exportPicture(steps({ picture: async () => null }))).toEqual({ end: ExportEnd.Failed, reason: 'Feega could not take a picture of this frame.' });
  });

  it('says why when the file cannot be kept', async () => {
    expect(await exportPicture(steps({ keep: async () => null }))).toEqual({ end: ExportEnd.Failed, reason: 'Feega could not save the file.' });
  });

  it('reports the copy in Downloads when there is no save dialog', async () => {
    const done = await exportPicture(steps({ keep: async () => ({ file: '.feega/a.png', saved: '/home/me/Downloads/a@1x.png' }) }));

    expect(done).toEqual({ end: ExportEnd.Saved, file: '/home/me/Downloads/a@1x.png', revealable: false });
  });

  it('reports the place the person chose in the save dialog', async () => {
    const done = await exportPicture(steps({ choose: async () => '/home/me/Desktop/a.png' }));

    expect(done).toEqual({ end: ExportEnd.Saved, file: '/home/me/Desktop/a.png', revealable: true });
  });

  it('is quiet when the person cancels the dialog', async () => {
    expect(await exportPicture(steps({ choose: async () => null }))).toEqual({ end: ExportEnd.Cancelled });
  });
});
