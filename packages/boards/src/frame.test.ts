import { describe, expect, it } from 'vitest';
import { FRAME_PRESETS, MAX_FRAME_EDGE, customSize, frameSource, headingOfFrameSource, sizeOfFrameSource, withFrameSize } from './frame';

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

  it('takes a typed width and height', () => {
    expect(customSize('1080', '1350')).toEqual({ w: 1080, h: 1350 });
    expect(customSize(' 800 ', '600.4')).toEqual({ w: 800, h: 600 });
  });

  it('refuses sizes that are not whole positive pixels within the limit', () => {
    expect(customSize('', '600')).toBeNull();
    expect(customSize('0', '600')).toBeNull();
    expect(customSize('abc', '600')).toBeNull();
    expect(customSize(String(MAX_FRAME_EDGE + 1), '600')).toBeNull();
  });

  it('rewrites the size stated in the code', () => {
    expect(sizeOfFrameSource(withFrameSize(frameSource({ w: 1080, h: 1350 }), { w: 1200, h: 630 }))).toEqual({ w: 1200, h: 630 });
  });

  it('leaves code without a stated size untouched', () => {
    const code = 'export default () => <div />';

    expect(withFrameSize(code, { w: 10, h: 10 })).toBe(code);
  });

  it('names a frame after its main heading', () => {
    expect(headingOfFrameSource('<h1 style={{ margin: 0 }}>Simple pricing for <em>bright</em> ideas</h1>')).toBe('Simple pricing for bright ideas');
    expect(headingOfFrameSource(frameSource({ w: 10, h: 10 }))).toBe('Headline');
  });

  it('gives no name when there is no readable heading', () => {
    expect(headingOfFrameSource('<div />')).toBeNull();
    expect(headingOfFrameSource('<h1>{title}</h1>')).toBeNull();
  });
});
