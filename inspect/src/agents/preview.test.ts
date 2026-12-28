import { describe, expect, it } from 'vitest';
import { CanvasTarget } from './canvas-shot';
import { ShowAction, ShowKind } from './show-steps';
import { PreviewKind, REFRESH_GAP_MS, attachmentNote, refreshWait, PreviewShape, changedSince, isBlankStill, labelOf, openStepOf, oldest, stepOf, parsePreviewFile, previewAsk, previewName, previewSpecOf, shapeOf } from './preview';

describe('previewName', () => {
  const at = (name: string) => parsePreviewFile(`/home/u/.feega/previews/abc/${name}`);

  it('reads back what it names', () => {
    const spec = { kind: PreviewKind.Page, target: '/blog/hello', extra: 'phone' };
    expect(at(previewName(spec, 42))).toEqual({ ...spec, stamp: 42 });
    expect(at(previewName({ kind: PreviewKind.Board, target: 'posters' }, 7))).toEqual({ kind: PreviewKind.Board, target: 'posters', stamp: 7 });
  });

  it('gives each picture its own file', () => {
    const spec = { kind: PreviewKind.Board, target: 'posters' };
    expect(previewName(spec, 1)).not.toBe(previewName(spec, 2));
  });

  it('ignores any other picture', () => {
    expect(at('a.png')).toBeNull();
    expect(parsePreviewFile('/p/.feega/shots/board--x----1.png')).toBeNull();
  });
});

describe('oldest', () => {
  it('lists what goes beyond the limit, oldest first', () => {
    const names = [3, 1, 2].map((stamp) => previewName({ kind: PreviewKind.Board, target: 'b' }, stamp));

    expect(oldest(names, 2)).toEqual([names[1]]);
    expect(oldest(names, 5)).toEqual([]);
  });
});

describe('isBlankStill', () => {
  it('tells the empty picture left by a failed drawing', () => {
    expect(isBlankStill('iVBORw0KGgo')).toBe(true);
    expect(isBlankStill('A'.repeat(500))).toBe(false);
  });
});

describe('previewAsk', () => {
  it('asks for one device frame of a page', () => {
    expect(previewAsk({ kind: PreviewKind.Page, target: '/about', extra: 'phone' })).toEqual({ target: CanvasTarget.Page, focus: '/about::phone', painted: true });
  });

  it('asks for every device of a page on the canvas', () => {
    expect(previewAsk({ kind: PreviewKind.Canvas, target: '/about' })).toEqual({ target: CanvasTarget.Page, focus: '/about', painted: true });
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
    expect(labelOf({ kind: PreviewKind.Page, target: '/about', extra: 'phone' })).toBe('About, phone');
    expect(labelOf({ kind: PreviewKind.Page, target: '/', extra: 'phone' })).toBe('Home, phone');
    expect(labelOf({ kind: PreviewKind.Canvas, target: '/about' })).toBe('About, all devices');
    expect(labelOf({ kind: PreviewKind.Board, target: 'posters' })).toBe('posters');
    expect(labelOf({ kind: PreviewKind.Frame, target: 'posters', extra: 'launch' })).toBe('posters, launch');
  });
});

describe('openStepOf', () => {
  it('opens what the card shows', () => {
    expect(openStepOf({ kind: PreviewKind.Frame, target: 'b', extra: 'f' })).toEqual({ action: ShowAction.Open, kind: ShowKind.Board, target: 'b', frame: 'f' });
    expect(openStepOf({ kind: PreviewKind.Page, target: '/a', extra: 'phone' })).toEqual({ action: ShowAction.Open, kind: ShowKind.Page, target: '/a', value: 'phone' });
    expect(openStepOf({ kind: PreviewKind.Canvas, target: '/a' })).toEqual({ action: ShowAction.Open, kind: ShowKind.Page, target: '/a' });
  });
});

describe('stepOf', () => {
  it('is the way back from a spec to the step that drew it', () => {
    for (const spec of [{ kind: PreviewKind.Frame, target: 'b', extra: 'f' }, { kind: PreviewKind.Board, target: 'b' }, { kind: PreviewKind.Page, target: '/a', extra: 'phone' }, { kind: PreviewKind.Canvas, target: '/a' }]) {
      expect(previewSpecOf(stepOf(spec))).toEqual(spec);
    }
  });
});

describe('attachmentNote', () => {
  it('names the real reference and the picture for the agent', () => {
    expect(attachmentNote({ kind: PreviewKind.Frame, target: 'posters', extra: 'launch' }, '/s/a.png')).toBe('Attached from the editor: frame launch of board posters. Picture: /s/a.png');
    expect(attachmentNote({ kind: PreviewKind.Page, target: '/about', extra: 'phone' }, null)).toBe('Attached from the editor: page /about, device phone');
  });
});

describe('refreshWait', () => {
  it('draws one picture at a time and not more often than the gap', () => {
    expect(refreshWait('a', 0, 100000)).toBe(REFRESH_GAP_MS);
    expect(refreshWait(null, 1000, 2000)).toBe(REFRESH_GAP_MS - 1000);
    expect(refreshWait(null, 0, 10 * REFRESH_GAP_MS)).toBe(0);
  });
});
