import { describe, expect, it } from 'vitest';
import { openPicture, sealPicture, type PictureAad } from './seal';

const SECRET = 'super-secret-cloud-chats-key';
const OTHER_SECRET = 'other-secret-cloud-chats-key';
const BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

const AAD: PictureAad = {
  projectId: '11111111-1111-4111-8111-111111111111',
  authorId: '22222222-2222-4222-8222-222222222222',
  pictureId: '33333333-3333-4333-8333-333333333333'
};

describe('cloud chat picture sealing', () => {
  it('roundtrips bytes with the project key and a v1 envelope', () => {
    const sealed = sealPicture(BYTES, SECRET, AAD);

    expect(sealed.startsWith('v1.')).toBe(true);
    expect([...openPicture(sealed, SECRET, AAD)]).toEqual([...BYTES]);
  });

  it('uses the same project key as the words', () => {
    const sealed = sealPicture(BYTES, SECRET, AAD);

    expect(() => openPicture(sealed, OTHER_SECRET, AAD)).toThrow();
    expect(() => openPicture(sealed, SECRET, { ...AAD, projectId: '44444444-4444-4444-8444-444444444444' })).toThrow();
  });

  it('fails when copied to another author or picture', () => {
    const sealed = sealPicture(BYTES, SECRET, AAD);

    expect(() => openPicture(sealed, SECRET, { ...AAD, authorId: '55555555-5555-4555-8555-555555555555' })).toThrow();
    expect(() => openPicture(sealed, SECRET, { ...AAD, pictureId: '66666666-6666-4666-8666-666666666666' })).toThrow();
    expect(() => openPicture('v1.short', SECRET, AAD)).toThrow();
  });
});
