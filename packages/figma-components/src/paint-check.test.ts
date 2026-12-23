import { describe, expect, it } from 'vitest';
import type { FigmaNode } from './figma-file';
import { frame, solid, text } from './fixtures';
import { MarkKind, marksOf, missedMarks, type Pixel, type Sampler } from './paint-check';

const CLEAR: Pixel = { r: 255, g: 255, b: 255, alpha: 0 };
const INK: Pixel = { r: 20, g: 20, b: 20, alpha: 1 };

const canvas = (...painted: { x: number; y: number; width: number; height: number; pixel?: Pixel }[]): Sampler => (x, y) =>
  painted.reduce<Pixel>((current, { x: left, y: top, width, height, pixel = INK }) => (x >= left && x < left + width && y >= top && y < top + height ? pixel : current), CLEAR);

const box = (extra: Partial<FigmaNode>): FigmaNode => frame('1:1', 'Root', { absoluteBoundingBox: { x: 100, y: 100, width: 60, height: 40 }, ...extra });

const BOTTOM_LINE = { strokes: [solid('#000000')], strokeWeight: 1, strokeAlign: 'INSIDE', individualStrokeWeights: { top: 0, right: 0, bottom: 1, left: 0 } };

describe('what a source node should paint', () => {
  it('lists the sides that have a stroke weight, and nothing for a node without a paint', () => {
    expect(marksOf(box(BOTTOM_LINE)).map((mark) => [mark.kind, mark.side])).toEqual([[MarkKind.Stroke, 'bottom']]);
    expect(marksOf(box({}))).toEqual([]);
  });

  it('leaves out hidden nodes, hidden paints and the nodes below them', () => {
    const hidden = box({ visible: false, fills: [solid('#000000')] });

    expect(marksOf(box({ children: [hidden], fills: [{ ...solid('#000000'), visible: false }] }))).toEqual([]);
  });

  it('measures positions from the frame, not the page', () => {
    const inner = frame('1:2', 'Inner', { fills: [solid('#000000')], absoluteBoundingBox: { x: 110, y: 120, width: 10, height: 10 } });

    expect(marksOf(box({ children: [inner] }))[0]).toMatchObject({ x: 10, y: 20 });
  });
});

describe('is something painted at its place', () => {
  const marks = marksOf(box(BOTTOM_LINE));
  const line = (offset: number) => canvas({ x: 0, y: 0, width: 60, height: 40, pixel: { r: 255, g: 255, b: 255, alpha: 1 } }, { x: 0, y: 39 + offset, width: 60, height: 1 });

  it('sees the line where it should be', () => {
    expect(missedMarks(marks, line(0))).toEqual([]);
  });

  it('forgives a pixel of drift', () => {
    expect(missedMarks(marks, line(-1))).toEqual([]);
  });

  it('reports a line that is not there', () => {
    expect(missedMarks(marks, canvas({ x: 0, y: 0, width: 60, height: 40, pixel: { r: 255, g: 255, b: 255, alpha: 1 } }))).toHaveLength(1);
  });

  it('reports a line painted on the wrong side', () => {
    expect(missedMarks(marks, canvas({ x: 0, y: 0, width: 60, height: 40, pixel: { r: 255, g: 255, b: 255, alpha: 1 } }, { x: 0, y: 0, width: 60, height: 1 }))).toHaveLength(1);
  });

  it('sees text ink and reports a blank box', () => {
    const word = marksOf(box({ children: [{ ...text('1:3', 'Hi', { fills: [solid('#000000')] }), absoluteBoundingBox: { x: 100, y: 100, width: 20, height: 10 } }] }));
    const bare = canvas({ x: 0, y: 0, width: 60, height: 40, pixel: { r: 255, g: 255, b: 255, alpha: 1 } });

    expect(missedMarks(word, bare)).toHaveLength(1);
    expect(missedMarks(word, canvas({ x: 0, y: 0, width: 60, height: 40, pixel: { r: 255, g: 255, b: 255, alpha: 1 } }, { x: 2, y: 3, width: 6, height: 2 }))).toEqual([]);
  });

  it('sees a fill that differs from its surroundings', () => {
    const filled = marksOf(box({ fills: [solid('#000000')] }));

    expect(missedMarks(filled, canvas({ x: 0, y: 0, width: 60, height: 40 }))).toEqual([]);
    expect(missedMarks(filled, canvas())).toHaveLength(1);
  });
});
