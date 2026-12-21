import { describe, expect, it } from 'vitest';
import { FRAME_PRESETS, frameSource, sizeOfFrameSource } from './frame';

describe('graphic frame source', () => {
  it('is a React component with a default export sized as asked', () => {
    const code = frameSource({ w: 1080, h: 1350 });

    expect(code).toContain('export default function');
    expect(sizeOfFrameSource(code)).toEqual({ w: 1080, h: 1350 });
  });

  it('reads the size back from code an agent edited', () => {
    expect(sizeOfFrameSource(frameSource({ w: 1200, h: 630 }).replace('1200', '1000'))).toEqual({ w: 1000, h: 630 });
  });

  it('gives no size when the code does not state one', () => {
    expect(sizeOfFrameSource('export default () => <div />')).toBeNull();
  });

  it('offers the three social sizes', () => {
    expect(FRAME_PRESETS.map((one) => `${one.w}x${one.h}`)).toEqual(['1200x630', '1080x1350', '1080x1920']);
  });
});
