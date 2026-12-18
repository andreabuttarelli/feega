import { describe, expect, it } from 'vitest';
import { Opening, openingOf, pathOf } from './frame-opening';

const at = 'http://localhost:5173/pricing?feega=1';
const ready = { at, bridged: true, failed: false };

describe('openingOf', () => {
  it('navigates inside a ready frame to another page of the same app', () => {
    expect(openingOf({ ...ready, to: 'http://localhost:5173/changelog?feega=1' })).toBe(Opening.Navigate);
  });

  it('stays when the frame already shows the page', () => {
    expect(openingOf({ ...ready, to: at })).toBe(Opening.Stay);
  });

  it('reloads a page on another origin', () => {
    expect(openingOf({ ...ready, to: 'https://example.com/changelog' })).toBe(Opening.Reload);
  });

  it('reloads when the page changes only its query, so the app reads it again', () => {
    expect(openingOf({ ...ready, to: 'http://localhost:5173/pricing?feega=1&theme=dark' })).toBe(Opening.Reload);
  });

  it('reloads a frame whose bridge never answered', () => {
    expect(openingOf({ ...ready, bridged: false, to: 'http://localhost:5173/changelog?feega=1' })).toBe(Opening.Reload);
  });

  it('reloads a frame that failed', () => {
    expect(openingOf({ ...ready, failed: true, to: 'http://localhost:5173/changelog?feega=1' })).toBe(Opening.Reload);
  });

  it('reloads a frame that has no page yet', () => {
    expect(openingOf({ ...ready, at: null, to: 'http://localhost:5173/changelog?feega=1' })).toBe(Opening.Reload);
  });
});

describe('pathOf', () => {
  it('keeps the path and the query the app routes on', () => {
    expect(pathOf('http://localhost:5173/blog/one?feega=1#top')).toBe('/blog/one?feega=1');
  });
});
