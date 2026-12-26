import { expect, test } from 'vitest';
import { StepKind } from '../host/flow-record';
import { begin, finish, onImage, onQuiet, onStep, type Recording } from './flow-session';

const VIEWPORT = { w: 1440, h: 900 };
const RECT = { x: 24, y: 400, w: 200, h: 56 };
const click = { kind: StepKind.Click, text: 'Start', src: null, rect: RECT, url: '/', scroll: 3000 };

const settled = (rec: Recording, url: string, image: string) => {
  const next = onQuiet(rec, url, undefined, rec.actions.length ? rec.actions.at(-1)!.scroll : 0);

  return onImage(next.rec, next.capture!, image);
};

test('a click below the fold keeps the picture of what was on screen', () => {
  let rec = settled(begin('/', VIEWPORT), '/', 'top');
  const scrolled = onQuiet(rec, '/', undefined, 3000);
  rec = onImage(scrolled.rec, scrolled.capture!, 'scrolled');
  rec = settled(onStep(rec, click), '/done', 'done');

  const { flow, images } = finish(rec, 'f', [])!;

  expect(flow.steps.map((step) => step.kind)).toEqual(['scroll', 'click', 'navigate']);
  expect(flow.steps[0].scroll).toBe(3000);
  expect(flow.steps[1].box).toEqual({ x: 0.0167, y: 0.4444, w: 0.1389, h: 0.0622 });
  expect(images.map((image) => [image.path, image.data])).toEqual([['f/01.webp', 'top'], ['f/02.webp', 'scrolled'], ['f/03.webp', 'done']]);
});

test('a scroll that did not move the page asks for no new picture', () => {
  const rec = settled(begin('/', VIEWPORT), '/', 'top');

  expect(onQuiet(rec, '/', undefined, 0).capture).toBeNull();
});
