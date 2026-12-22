import { describe, expect, it } from 'vitest';
import { ItemKind, type Item } from '../../../packages/boards/src/model';
import { ALL_SIZES } from '@feega/live-edit/breakpoints';
import { boardSummaryOf, componentNameOf, componentUrlOf, frameFileOf, frameNameOf, frameShotUrlOf, frameUrlOf, insideTarget, insideTile, textDeviceOf, tilesOf } from './board-frame';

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
    expect(insideTarget(ItemKind.Frame, 'lg')).toBe(ALL_SIZES);
    expect(insideTarget(ItemKind.Frame, undefined)).toBe(ALL_SIZES);
  });

  it('writes the text of a frame for every size, never for a device', () => {
    expect(textDeviceOf(ItemKind.Frame, 'tablet')).toBeUndefined();
    expect(textDeviceOf(ItemKind.View, 'tablet')).toBeUndefined();
    expect(textDeviceOf(null, 'tablet')).toBe('tablet');
    expect(textDeviceOf(ItemKind.Component, 'tablet')).toBe('tablet');
  });

  it('writes an edit inside an app view to the breakpoint of its width', () => {
    expect(insideTarget(ItemKind.View, 'max-sm')).toBe('max-sm');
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

const specOf = (variants: { name: string; props: Record<string, unknown> }[], width?: number) => JSON.stringify({ file: 'src/Button.tsx', export: 'Button', ...(width && { width }), variants });
const component = (content: string): Item => ({ id: 'button', kind: ItemKind.Component, x: 0, y: 0, w: 420, h: 200, author: null, source: 'button.json', content });
const BASE = 'http://127.0.0.1:5173';

describe('component items on a board', () => {
  it('mounts the app file with every variant in one row', () => {
    const url = new URL(frameUrlOf(BASE, 'launch', component(specOf([{ name: 'Primary', props: { tone: 'primary' } }], 320)))!);

    expect(url.pathname).toBe('/__feega/mount');
    expect(url.searchParams.get('file')).toBe('src/Button.tsx');
    expect(url.searchParams.get('name')).toBe('Button');
    expect(url.searchParams.get('row')).toBe('1');
    expect(url.searchParams.get('width')).toBe('320');
    expect(JSON.parse(url.searchParams.get('variants')!)).toEqual([{ name: 'Primary', props: { tone: 'primary' } }]);
  });

  it('keeps the address of a live tile when only the variants change, so the page does not reload', () => {
    const before = frameUrlOf(BASE, 'launch', component(specOf([{ name: 'A', props: {} }])));
    const after = frameUrlOf(BASE, 'launch', component(specOf([{ name: 'A', props: { size: 'lg' } }, { name: 'B', props: {} }])));

    expect(after).toBe(before);
  });

  it('shoots the current variants, not the first ones', () => {
    const url = new URL(frameShotUrlOf(BASE, 'launch', component(specOf([{ name: 'A', props: { size: 'lg' } }])))!);

    expect(JSON.parse(url.searchParams.get('variants')!)[0].props).toEqual({ size: 'lg' });
    expect(url.searchParams.has('live')).toBe(false);
  });

  it('turns a component item into a tile and counts it in the summary', () => {
    const item = component(specOf([{ name: 'A', props: {} }]));

    expect(tilesOf([item], 'launch', BASE, []).map((one) => one.key)).toEqual(['button']);
    expect(boardSummaryOf({ id: 'launch', title: 'Launch', items: [item, frame] })).toBe('Launch · 1 component, 1 frame');
  });

  it('is named after the export, and has no address when the file is broken', () => {
    expect(componentNameOf(component(specOf([{ name: 'A', props: {} }])))).toBe('Button');
    expect(frameUrlOf(BASE, 'launch', component('nope'))).toBeNull();
    expect(componentUrlOf(null, { file: 'a.tsx', export: 'A', variants: [] }, {})).toBeNull();
  });
});


describe('the outline of a picked element', () => {
  it('stays inside its view', () => {
    expect(insideTile({ x: -40, y: 10, width: 2000, height: 5000 }, { width: 1440, height: 900 })).toEqual({ x: 0, y: 10, width: 1440, height: 890 });
  });

  it('is empty for an element wholly outside the view', () => {
    expect(insideTile({ x: 1500, y: 0, width: 50, height: 50 }, { width: 1440, height: 900 }).width).toBe(0);
  });
});
