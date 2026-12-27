import { describe, expect, it } from 'vitest';
import { desktopFramePad } from './frame';

const insets = { top: 24, right: 0, bottom: 20, left: 0 };
const none = { top: 0, right: 0, bottom: 0, left: 0 };

describe('desktopFramePad', () => {
  it('keeps the desktop editor out of the iPad status bar and home bar', () => {
    expect(desktopFramePad(1024, insets, true)).toEqual(insets);
    expect(desktopFramePad(820, insets, true)).toEqual(insets);
  });

  it('leaves safe areas to the editor in its phone layout', () => {
    expect(desktopFramePad(390, insets, true)).toEqual(none);
    expect(desktopFramePad(844, insets, false)).toEqual(none);
  });
});

describe('onDesktopFrame', () => {
  it('shows the leave strip on a wide iPad window only', async () => {
    const { onDesktopFrame } = await import('./frame');
    expect(onDesktopFrame(1194, true)).toBe(true);
    expect(onDesktopFrame(390, true)).toBe(false);
    expect(onDesktopFrame(1194, false)).toBe(false);
  });
});
