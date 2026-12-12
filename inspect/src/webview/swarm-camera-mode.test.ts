import { describe, expect, it } from 'vitest';
import { CameraEvent, CameraMode, nextMode } from './swarm-camera-mode';

describe('the swarm camera mode', () => {
  it('starts following only when the user turns it on', () => {
    expect(nextMode(CameraMode.Off, CameraEvent.Toggle)).toBe(CameraMode.Follow);
    expect(nextMode(CameraMode.Follow, CameraEvent.Toggle)).toBe(CameraMode.Off);
  });

  it('turns off at any user pan, zoom or wheel', () => {
    expect(nextMode(CameraMode.Follow, CameraEvent.Gesture)).toBe(CameraMode.Off);
    expect(nextMode(CameraMode.Once, CameraEvent.Gesture)).toBe(CameraMode.Off);
    expect(nextMode(CameraMode.Off, CameraEvent.Gesture)).toBe(CameraMode.Off);
  });

  it('focuses once on a persona and goes back to where it was', () => {
    expect(nextMode(CameraMode.Off, CameraEvent.Focus)).toBe(CameraMode.Once);
    expect(nextMode(CameraMode.Once, CameraEvent.Focused)).toBe(CameraMode.Off);
  });

  it('keeps following after a focus on a persona', () => {
    expect(nextMode(CameraMode.Follow, CameraEvent.Focus)).toBe(CameraMode.Follow);
    expect(nextMode(CameraMode.Follow, CameraEvent.Focused)).toBe(CameraMode.Follow);
  });
});
