import { describe, expect, it } from 'vitest';
import { pictureSkip, PictureSkip, type PictureScene } from './picture-gate';

const scene = (over: Partial<PictureScene> = {}): PictureScene => ({ inCloud: false, phone: false, needsSignIn: false, hasTarget: true, hasWidth: true, ...over });

describe('when a project picture is not taken', () => {
  it('takes one from an ordinary page', () => {
    expect(pictureSkip(scene())).toBeNull();
  });

  it.each([
    ['a page that needs sign-in, never a picture of a login form', { needsSignIn: true }, PictureSkip.SignIn],
    ['a Cloud machine, so the capture never keeps it awake', { inCloud: true }, PictureSkip.Cloud],
    ['a phone', { phone: true }, PictureSkip.Phone],
    ['a frame with no page', { hasTarget: false }, PictureSkip.NoPage],
    ['a frame with no desktop width', { hasWidth: false }, PictureSkip.NoWidth]
  ])('skips %s', (_name, over, reason) => {
    expect(pictureSkip(scene(over))).toBe(reason);
  });
});
