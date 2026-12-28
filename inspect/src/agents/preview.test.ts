import { describe, expect, it } from 'vitest';
import { CanvasTarget } from './canvas-shot';
import { ShowAction, ShowKind } from './show-steps';
import { PreviewKind, PreviewShape, changedSince, labelOf, openStepOf, parsePreviewFile, previewAsk, previewSpecOf, previewFile, shapeOf } from './preview';

describe('previewFile', () => {
  it('names the picture after what it shows and reads back', () => {
    const spec = { kind: PreviewKind.Frame, target: 'posters', extra: 'launch' };
    expect(parsePreviewFile(previewFile(spec))).toEqual(spec);
  });

  it('keeps a route with slashes whole', () => {
    const spec = { kind: PreviewKind.Page, target: '/blog/hello', extra: 'phone' };
    expect(parsePreviewFile(previewFile(spec))).toEqual(spec);
  });

  it('ignores any other picture', () => {
    expect(parsePreviewFile('.feega/shots/a.png')).toBeNull();
    expect(parsePreviewFile('.feega/previews/readme.png')).toBeNull();
  });
});

describe('previewAsk', () => {
  it('asks for one device frame of a page', () => {
    expect(previewAsk({ kind: PreviewKind.Page, target: '/about', extra: 'phone' })).toEqual({ target: CanvasTarget.Page, focus: '/about::phone' });
  });

  it('asks for every device of a page on the canvas', () => {
    expect(previewAsk({ kind: PreviewKind.Canvas, target: '/about' })).toEqual({ target: CanvasTarget.Page, focus: '/about' });
  });

  it('asks for a board, or one frame of it', () => {
    expect(previewAsk({ kind: PreviewKind.Board, target: 'posters' })).toEqual({ target: CanvasTarget.Board, focus: 'posters' });
    expect(previewAsk({ kind: PreviewKind.Frame, target: 'posters', extra: 'launch' })).toEqual({ target: CanvasTarget.Board, focus: 'posters/launch' });
  });
});

describe('shapeOf', () => {
  it('draws a phone tall and the rest wide', () => {
    expect(shapeOf({ kind: PreviewKind.Page, target: '/', extra: 'phone' })).toBe(PreviewShape.Tall);
    expect(shapeOf({ kind: PreviewKind.Page, target: '/', extra: 'desktop' })).toBe(PreviewShape.Wide);
    expect(shapeOf({ kind: PreviewKind.Canvas, target: '/' })).toBe(PreviewShape.Wide);
    expect(shapeOf({ kind: PreviewKind.Frame, target: 'b', extra: 'f' })).toBe(PreviewShape.Square);
    expect(shapeOf({ kind: PreviewKind.Board, target: 'b' })).toBe(PreviewShape.Wide);
  });
});

describe('changedSince', () => {
  it('is true only when the project changed after the picture', () => {
    expect(changedSince(100, 200)).toBe(true);
    expect(changedSince(300, 200)).toBe(false);
    expect(changedSince(100, null)).toBe(false);
  });
});

describe('previewSpecOf', () => {
  const present = { action: ShowAction.Present };

  it('reads a page on one device, or on the whole canvas', () => {
    expect(previewSpecOf({ ...present, kind: ShowKind.Page, target: '/a', value: 'phone' })).toEqual({ kind: PreviewKind.Page, target: '/a', extra: 'phone' });
    expect(previewSpecOf({ ...present, kind: ShowKind.Page, target: '/a' })).toEqual({ kind: PreviewKind.Canvas, target: '/a' });
  });

  it('reads a board or one frame of it', () => {
    expect(previewSpecOf({ ...present, kind: ShowKind.Board, target: 'b' })).toEqual({ kind: PreviewKind.Board, target: 'b' });
    expect(previewSpecOf({ ...present, kind: ShowKind.Board, target: 'b', frame: 'f' })).toEqual({ kind: PreviewKind.Frame, target: 'b', extra: 'f' });
  });

  it('refuses what has no picture', () => {
    expect(previewSpecOf({ ...present, kind: ShowKind.Flow, target: 'x' })).toBeNull();
    expect(previewSpecOf({ ...present, kind: ShowKind.Page })).toBeNull();
  });
});

describe('labelOf', () => {
  it('names a page with its device, a board, and a frame', () => {
    expect(labelOf({ kind: PreviewKind.Page, target: '/about', extra: 'phone' })).toBe('/about, phone');
    expect(labelOf({ kind: PreviewKind.Canvas, target: '/about' })).toBe('/about, all devices');
    expect(labelOf({ kind: PreviewKind.Board, target: 'posters' })).toBe('posters');
    expect(labelOf({ kind: PreviewKind.Frame, target: 'posters', extra: 'launch' })).toBe('posters / launch');
  });
});

describe('openStepOf', () => {
  it('opens what the card shows', () => {
    expect(openStepOf({ kind: PreviewKind.Frame, target: 'b', extra: 'f' })).toEqual({ action: ShowAction.Open, kind: ShowKind.Board, target: 'b', frame: 'f' });
    expect(openStepOf({ kind: PreviewKind.Page, target: '/a', extra: 'phone' })).toEqual({ action: ShowAction.Open, kind: ShowKind.Page, target: '/a', value: 'phone' });
    expect(openStepOf({ kind: PreviewKind.Canvas, target: '/a' })).toEqual({ action: ShowAction.Open, kind: ShowKind.Page, target: '/a' });
  });
});
