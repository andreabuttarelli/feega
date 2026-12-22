import { describe, expect, it } from 'vitest';
import { ItemKind, type Item } from '../../../packages/boards/src/model';
import { ALL_SIZES } from '@feega/live-edit/breakpoints';
import { boardSummaryOf, frameFileOf, frameNameOf, frameShotUrlOf, frameUrlOf, insideTarget, tilesOf } from './board-frame';

const frame: Item = { id: 'poster', kind: ItemKind.Frame, x: 10, y: 20, w: 1080, h: 1350, author: null, source: 'poster.tsx', content: '' };
const text: Item = { id: 'note', kind: ItemKind.Text, x: 0, y: 0, w: 200, h: 60, author: null, source: 'note.txt', content: 'hi' };

describe('graphic frames on a board', () => {
  it('mounts the frame file through the dev server without a page of its own', () => {
    const url = new URL(frameUrlOf('http://127.0.0.1:5173', 'launch', frame)!);

    expect(url.pathname).toBe('/__feega/mount');
    expect(url.searchParams.get('file')).toBe('.feega/boards/launch/poster.tsx');
    expect(url.searchParams.has('fit')).toBe(false);
    expect(url.searchParams.get('bare')).toBe('1');
  });

  it('has no address when no dev server is running', () => {
    expect(frameUrlOf(null, 'launch', frame)).toBeNull();
  });

  it('turns only frames into tiles, at their place on the board', () => {
    const tiles = tilesOf([text, frame], 'launch', 'http://127.0.0.1:5173', []);

    expect(tiles.map((one) => [one.key, one.x, one.y, one.width, one.height])).toEqual([['poster', 10, 20, 1080, 1350]]);
  });

  it('turns an app view into a tile of the running app at its route', () => {
    const view: Item = { id: 'faq', kind: ItemKind.View, x: 0, y: 0, w: 390, h: 844, author: null, source: 'faq.json', content: JSON.stringify({ route: '/pricing', device: 'phone', scroll: { top: 900, inner: [] }, steps: [] }) };

    const [tile] = tilesOf([view], 'launch', 'http://127.0.0.1:5173', []);

    expect(tile.target).toBe('http://127.0.0.1:5173/pricing');
    expect(tilesOf([view], 'launch', null, [])[0].target).toBeNull();
  });

  it('leaves hidden frames out', () => {
    expect(tilesOf([frame], 'launch', 'http://127.0.0.1:5173', ['poster'])).toEqual([]);
  });

  it('names the file an element edit lands in', () => {
    expect(frameFileOf('launch', frame)).toBe('.feega/boards/launch/poster.tsx');
  });

  it('writes every edit inside a frame to the base style', () => {
    expect(insideTarget('poster', 'lg')).toBe(ALL_SIZES);
    expect(insideTarget('poster', undefined)).toBe(ALL_SIZES);
  });

  it('leaves the target alone outside a frame', () => {
    expect(insideTarget(null, 'lg')).toBe('lg');
  });

  it('captures a frame from a page without the editor bridge', () => {
    const url = new URL(frameShotUrlOf('http://127.0.0.1:5173', 'launch', frame)!);

    expect(url.searchParams.get('file')).toBe('.feega/boards/launch/poster.tsx');
    expect(url.searchParams.get('bare')).toBe('1');
    expect(url.searchParams.has('live')).toBe(false);
  });

  it('shows the name the user gave a frame', () => {
    expect(frameNameOf({ ...frame, name: 'Launch poster', content: '<h1>Other</h1>' })).toBe('Launch poster');
  });

  it('names a frame after its heading, then after its size', () => {
    expect(frameNameOf({ ...frame, content: '<h1>Simple pricing</h1>' })).toBe('Simple pricing');
    expect(frameNameOf(frame)).toBe('Frame 1080×1350');
  });

  it('sums up what a board holds for the right bar', () => {
    expect(boardSummaryOf({ id: 'launch', title: 'Launch', items: [] })).toBe('Launch · empty');
    expect(boardSummaryOf({ id: 'launch', title: 'Launch', items: [{ ...frame, content: '' }, { ...text, content: 'hi' }] })).toBe('Launch · 1 frame, 1 other item');
  });
});
