import { expect, it } from 'vitest';
import { camerasOf, placeCameras, showsAny } from './place-cameras';

const SCROLLED = { scale: 0.4, x: 80, y: -5800 };
const ZOOMED = { scale: 1.2, x: -300, y: 40 };

it('gives Flows its own camera back, never the one of the Editor', () => {
  const cameras = placeCameras();

  cameras.left('/', SCROLLED);
  expect(cameras.entered(null, '/')).toBeNull();

  cameras.left(null, ZOOMED);
  expect(cameras.entered('/', null)).toEqual(SCROLLED);

  cameras.left('/', SCROLLED);
  expect(cameras.entered(null, '/')).toEqual(ZOOMED);
});

it('fits a page that was not the one left, and one opened from another page', () => {
  const cameras = placeCameras();
  cameras.left('/', SCROLLED);
  cameras.left(null, null);

  expect(cameras.entered('/pricing', null)).toBeNull();
  expect(cameras.entered('/', '/pricing')).toBeNull();
});

it('keeps them while Boards or Data are up, and forgets them with the project', () => {
  camerasOf('http://127.0.0.1:1').left('/', SCROLLED);
  camerasOf('http://127.0.0.1:1').left(null, ZOOMED);

  expect(camerasOf('http://127.0.0.1:1').reopened(null)).toEqual(ZOOMED);
  expect(camerasOf('http://127.0.0.1:1').reopened('/')).toEqual(SCROLLED);
  expect(camerasOf('http://127.0.0.1:2').reopened(null)).toBeNull();
});

it('knows a camera that shows nothing', () => {
  const cards = { x: 0, y: 0, width: 1440, height: 900 };
  const viewport = { w: 900, h: 800 };

  expect(showsAny(cards, { scale: 0.4, x: 80, y: 100 }, viewport)).toBe(true);
  expect(showsAny(cards, SCROLLED, viewport)).toBe(false);
  expect(showsAny(cards, { scale: 0.4, x: 900, y: 100 }, viewport)).toBe(false);
});
