import { describe, expect, it } from 'vitest';
import { effectiveOf, sidesOfArea, sizeAfterReport } from './board-area';

describe('the area a component really has', () => {
  it('uses what the file fixes before anything measured', () => {
    expect(effectiveOf({ w: 640 }, { w: 1280, h: 800 })).toEqual({ w: 640, h: 800 });
  });

  it('hugs a side that neither the file nor the measuring gave a size', () => {
    expect(effectiveOf(undefined, { w: 480 })).toEqual({ w: 480 });
    expect(effectiveOf(undefined, undefined)).toEqual({});
  });

  it('lets a side the person sent back to hugging hug, whatever was measured', () => {
    expect(effectiveOf(undefined, { w: 1280, h: 800 }, { w: true, h: false })).toEqual({ h: 800 });
  });

  it('does not let a release hide what the file fixes', () => {
    expect(effectiveOf({ w: 640 }, undefined, { w: true, h: false })).toEqual({ w: 640 });
  });

  it('tells which sides are fixed', () => {
    expect(sidesOfArea({ w: 480 })).toEqual({ w: true, h: false });
    expect(sidesOfArea({})).toEqual({ w: false, h: false });
  });
});

describe('the size of the item after the page reported', () => {
  it('keeps a fixed side and follows the content on a side that hugs', () => {
    expect(sizeAfterReport({ w: 1280 }, { width: 900, height: 300 })).toEqual({ w: 1280, h: 300 });
    expect(sizeAfterReport({}, { width: 96, height: 36 })).toEqual({ w: 96, h: 36 });
    expect(sizeAfterReport({ w: 1280, h: 800 }, { width: 5, height: 5 })).toEqual({ w: 1280, h: 800 });
  });
});
