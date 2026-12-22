import { describe, expect, it } from 'vitest';
import { CAMERA_DENIED, NO_CAMERA } from './photos';
import { Facing, Stage, flipped, stageOf, wordsOf } from './camera';

const granted = { granted: true, canAskAgain: true };
const refused = { granted: false, canAskAgain: false };
const unasked = { granted: false, canAskAgain: true };

describe('camera stage', () => {
  it('waits while the permission is unknown', () => {
    expect(stageOf({ permission: null, shot: null, broken: false })).toBe(Stage.Checking);
  });

  it('asks when the permission was never asked', () => {
    expect(stageOf({ permission: unasked, shot: null, broken: false })).toBe(Stage.Ask);
  });

  it('points to Settings when the permission was refused for good', () => {
    expect(stageOf({ permission: refused, shot: null, broken: false })).toBe(Stage.Settings);
  });

  it('shows the live view once allowed', () => {
    expect(stageOf({ permission: granted, shot: null, broken: false })).toBe(Stage.Live);
  });

  it('shows the picture to keep or retake once one was taken', () => {
    expect(stageOf({ permission: granted, shot: 'file:///a.jpg', broken: false })).toBe(Stage.Review);
  });

  it('says there is no camera when the device has none, even if allowed', () => {
    expect(stageOf({ permission: granted, shot: null, broken: true })).toBe(Stage.Missing);
  });

  it('says there is no camera before asking for a permission it cannot use', () => {
    expect(stageOf({ permission: unasked, shot: null, broken: true })).toBe(Stage.Missing);
  });
});

describe('camera words', () => {
  it('explains a missing camera', () => {
    expect(wordsOf(Stage.Missing)).toBe(NO_CAMERA);
  });

  it('explains a refused permission', () => {
    expect(wordsOf(Stage.Settings)).toBe(CAMERA_DENIED);
  });

  it('has no words while the view is live', () => {
    expect(wordsOf(Stage.Live)).toBeNull();
  });
});

describe('flip', () => {
  it('turns the back camera to the front and again', () => {
    expect(flipped(Facing.Back)).toBe(Facing.Front);
    expect(flipped(Facing.Front)).toBe(Facing.Back);
  });
});
