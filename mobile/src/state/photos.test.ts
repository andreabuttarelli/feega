import { describe, expect, it } from 'vitest';
import { CAMERA_DENIED, MAX_PHOTOS, NO_CAMERA, NO_IMAGES, cameraFailure, leftOutNote, photoRows, withPhotos, withoutPhoto, type Photo } from './photos';

const photo = (id: string): Photo => ({ id, uri: `file:///${id}.jpg`, width: 800, height: 600 });

describe('photos in the composer', () => {
  it(`keeps at most ${MAX_PHOTOS} and counts what it left out`, () => {
    const have = [photo('a'), photo('b'), photo('c')];
    const { photos, leftOut } = withPhotos(have, [photo('d'), photo('e'), photo('f'), photo('g')]);

    expect(photos.map((one) => one.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(leftOut).toBe(2);
  });

  it('adds nothing when there is no room', () => {
    const full = ['a', 'b', 'c', 'd', 'e'].map(photo);

    expect(withPhotos(full, [photo('f')])).toEqual({ photos: full, leftOut: 1 });
  });

  it('removes one picture and keeps the order of the rest', () => {
    expect(withoutPhoto(['a', 'b', 'c'].map(photo), 'b').map((one) => one.id)).toEqual(['a', 'c']);
  });

  it('says how many pictures were left out', () => {
    expect(leftOutNote(0)).toBeNull();
    expect(leftOutNote(1)).toBe('1 picture left out: a message takes up to 5.');
    expect(leftOutNote(3)).toBe('3 pictures left out: a message takes up to 5.');
  });
});

describe('the picture rows of the plus menu', () => {
  it('are open for an agent that reads images', () => {
    expect(photoRows(true)).toEqual({ disabled: false, hint: null });
  });

  it("say what the desktop says when the agent can't read images", () => {
    expect(photoRows(false)).toEqual({ disabled: true, hint: NO_IMAGES });
    expect(NO_IMAGES).toBe("This agent can't read images");
  });

  it('wait for the first message of a new chat', () => {
    expect(photoRows(null)).toEqual({ disabled: true, hint: 'Send a first message, then add pictures' });
  });
});

describe('why the camera did not open', () => {
  it('says there is no camera on a simulator or a device without one', () => {
    expect(cameraFailure('Camera not available on simulator')).toBe(NO_CAMERA);
    expect(cameraFailure('Source type camera is not available')).toBe(NO_CAMERA);
  });

  it('says where to turn the camera on when it is denied', () => {
    expect(cameraFailure('Missing camera permission')).toBe(CAMERA_DENIED);
  });

  it('keeps the words of an error it does not know', () => {
    expect(cameraFailure('Disk full')).toBe('The camera did not open: Disk full');
  });
});
