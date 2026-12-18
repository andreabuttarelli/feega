import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShotOutcome } from '../host/external-shot';
import { EXTERNAL_PICTURE_WAIT_MS, externalPictures } from './external-picture';

const VIEWPORT = { w: 1280, h: 800 };

afterEach(() => vi.useRealTimers());

describe('externalPictures', () => {
  it('asks the host for the page and returns its picture as a png data url', async () => {
    const sent: unknown[] = [];
    const pictures = externalPictures((ask) => sent.push(ask));

    const picture = pictures.of(VIEWPORT)('https://oh.feega.app/login');
    pictures.answer(1, { outcome: ShotOutcome.Picture, png: 'AAAA' });

    expect(sent).toEqual([{ id: 1, url: 'https://oh.feega.app/login', viewport: VIEWPORT }]);
    expect(await picture).toEqual({ png: 'data:image/png;base64,AAAA' });
  });

  it('returns the reason when the host could not picture the page', async () => {
    const pictures = externalPictures(() => undefined);

    const picture = pictures.of(VIEWPORT)('https://a.test/');
    pictures.answer(1, { outcome: ShotOutcome.NoBrowser, reason: 'No browser found.' });

    expect(await picture).toEqual({ error: 'No browser found.' });
  });

  it('keeps two asks apart', async () => {
    const pictures = externalPictures(() => undefined);

    const first = pictures.of(VIEWPORT)('https://a.test/');
    const second = pictures.of(VIEWPORT)('https://b.test/');
    pictures.answer(2, { outcome: ShotOutcome.Picture, png: 'B' });
    pictures.answer(1, { outcome: ShotOutcome.Picture, png: 'A' });

    expect(await first).toEqual({ png: 'data:image/png;base64,A' });
    expect(await second).toEqual({ png: 'data:image/png;base64,B' });
  });

  it('gives up when the host never answers', async () => {
    vi.useFakeTimers();
    const pictures = externalPictures(() => undefined);

    const picture = pictures.of(VIEWPORT)('https://a.test/');
    await vi.advanceTimersByTimeAsync(EXTERNAL_PICTURE_WAIT_MS);

    expect(await picture).toEqual({ error: 'The browser did not answer.' });
  });

  it('ignores an answer nobody asked for', () => {
    const pictures = externalPictures(() => undefined);

    expect(() => pictures.answer(9, { outcome: ShotOutcome.Picture, png: 'X' })).not.toThrow();
  });
});
