import { describe, expect, it } from 'vitest';
import type { SendPicture } from '../transport/types';
import { Chip, type Context } from './context';
import type { Photo } from './photos';
import { restoreChips, restoreDeclined, restorePhotos, restoreText, takenPhotos } from './taken';

const photo = (id: string): Photo => ({ id, uri: `file:///${id}.jpg`, width: 800, height: 600 });
const held: SendPicture = { mimeType: 'image/jpeg', data: 'HELD' };
const file = (path: string): Context => ({ kind: Chip.File, path });

describe('the composer after a send', () => {
  it('takes out what was sent and leaves the pictures sent by a held message alone', () => {
    expect(takenPhotos([photo('a'), photo('b')])).toEqual({ sent: [photo('a'), photo('b')], left: [] });
    const current = [photo('c')];
    expect(takenPhotos(current, [held])).toEqual({ sent: [held], left: current });
  });

  it('gives back held pictures exactly as sent in front of the ones added since', () => {
    const restored = restorePhotos([held, photo('a')], [photo('b')]);

    expect(restored.map((one) => one.id.slice(0, 3))).toEqual(['tak', 'a', 'b']);
    expect(restored[0].picture).toEqual(held);
    expect(restored[0].uri).toBe(`data:${held.mimeType};base64,${held.data}`);
  });

  it('puts the sent text and chips back in front of what was added since', () => {
    expect(restoreText('sent', 'later')).toBe('sent\nlater');
    expect(restoreText('sent', '')).toBe('sent');
    expect(restoreChips([file('a')], [file('b')])).toEqual([file('a'), file('b')]);
  });

  it('gives back the declined text and the held pictures together', () => {
    const declined = restoreDeclined('sent', [held], 'later', [photo('b')]);

    expect(declined.text).toBe('sent\nlater');
    expect(declined.photos.map((one) => one.id.slice(0, 3))).toEqual(['tak', 'b']);
    expect(declined.photos[0].picture).toEqual(held);
  });
});
