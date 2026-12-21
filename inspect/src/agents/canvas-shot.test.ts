import { describe, expect, it } from 'vitest';
import { CanvasTarget, canvasShotQuery, parseCanvasShot } from './canvas-shot';

describe('the canvas screenshot ask', () => {
  it('survives the trip through a query', () => {
    const ask = { target: CanvasTarget.Page, focus: '/about::phone' };

    expect(parseCanvasShot(new URLSearchParams(canvasShotQuery(ask)))).toEqual(ask);
  });

  it('refuses a target that is not a canvas', () => {
    expect(parseCanvasShot(new URLSearchParams('target=desktop'))).toBeNull();
  });

  it('leaves focus out when empty', () => {
    expect(parseCanvasShot(new URLSearchParams('target=flows&focus=%20'))).toEqual({ target: CanvasTarget.Flows });
  });

  it('carries a request for the measured facts of a board item', () => {
    const ask = { target: CanvasTarget.Board, focus: 'kit/poster', facts: true };

    expect(parseCanvasShot(new URLSearchParams(canvasShotQuery(ask)))).toEqual(ask);
    expect(parseCanvasShot(new URLSearchParams('target=board&focus=kit%2Fposter'))).toEqual({ target: CanvasTarget.Board, focus: 'kit/poster' });
  });
});
