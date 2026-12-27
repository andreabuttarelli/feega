import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Palette, Pick } from '../messages';
import PhoneElement from './PhoneElement.svelte';
import { Place as ElementPlace, writeInSheet } from './phone-element';

const PICK: Pick = { source: { file: 'a.svelte', line: 1, col: 1 }, component: null, tag: 'h1', rect: { x: 0, y: 0, width: 100, height: 40 }, styles: {}, classes: '', rem: 16, viewport: 390, ownText: true, inlineText: true, elements: 0, name: 'h1', parentWidth: 390, instances: 1, instanceIndex: 0, usage: { index: 0, count: 1 }, classCount: 0, ancestors: [], rendered: 'Title' };
const PALETTE = { colors: [] } as unknown as Palette;
const noop = () => undefined;

let mounted: ReturnType<typeof mount> | null = null;

const screenOf = ({ innerHeight, scrollY, ...view }: { innerHeight: number; scrollY: number; height: number; offsetTop: number; pageTop: number }) => {
  vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), view));
  vi.stubGlobal('innerHeight', innerHeight);
  vi.stubGlobal('scrollY', scrollY);
};

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn());
  screenOf({ innerHeight: 800, height: 500, offsetTop: 0, pageTop: 0, scrollY: 0 });
});

afterEach(() => {
  mounted && void unmount(mounted);
  mounted = null;
  vi.unstubAllGlobals();
});

const writing = (onlift: () => void) => shownAs(true, onlift);

const shownAs = (editing: boolean, onlift: () => void, extra = {}) => {
  mounted = mount(PhoneElement, { target: document.body, props: { pick: PICK, palette: PALETTE, editing, advanced: undefined as never, images: [], previews: {}, onpreview: noop, onchange: noop, canUndo: false, canRedo: false, onundo: noop, onredo: noop, ontext: noop, onask: noop, onclose: noop, ondone: noop, onheight: noop, onlift, onfont: noop, onstructure: noop, ...extra } });
  flushSync();
};

describe('the element column beside the chat', () => {
  it('leaves the chat its only place to write while a text is written', () => {
    shownAs(true, noop, { place: ElementPlace.Column });

    expect(document.querySelector('[data-testid="phone-done"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="phone-ask-send"]')).toBeNull();
  });
});

describe('the phone sheet while a text is written', () => {
  it('lifts the element once, not again each time the page reports where it is', () => {
    const place = new SvelteMap([['y', 0]]);
    const onlift = vi.fn(() => void place.get('y'));
    writing(onlift);

    place.set('y', 1);
    flushSync();

    expect(onlift).toHaveBeenCalledTimes(1);
  });

  it('follows the text by what a taller keyboard takes', () => {
    const onlift = vi.fn();
    writing(onlift);

    Object.assign(window.visualViewport!, { height: 447 });
    window.visualViewport!.dispatchEvent(new Event('resize'));

    expect(onlift.mock.calls).toEqual([[424, undefined], [371, 53]]);
  });

  it('waits for the keyboard before it moves the page', () => {
    screenOf({ innerHeight: 800, height: 800, offsetTop: 0, pageTop: 0, scrollY: 0 });
    const onlift = vi.fn();
    writing(onlift);

    expect(onlift).not.toHaveBeenCalled();
  });

  it('keeps done above the keyboard when iOS scrolls the whole editor', () => {
    screenOf({ innerHeight: 817, height: 539, offsetTop: 57, pageTop: 57, scrollY: 57 });
    writing(noop);

    expect(document.querySelector<HTMLElement>('[data-testid="phone-done-bar"]')!.style.bottom).toBe('278px');
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });
});

describe('the phone sheet with the keyboard up', () => {
  it('sits above the keyboard and shows the field being written', async () => {
    shownAs(false, noop);
    const field = document.querySelector<HTMLInputElement>('[data-testid="phone-text"]')!;
    field.scrollIntoView = vi.fn();
    field.focus();
    window.visualViewport!.dispatchEvent(new Event('resize'));
    await tick();

    expect(document.querySelector<HTMLElement>('[data-testid="phone-element"]')!.style.getPropertyValue('--keys')).toBe('300px');
    expect(field.scrollIntoView).toHaveBeenCalled();
  });

  it('closes the keyboard when the check key ends the text', () => {
    shownAs(false, noop);
    const field = document.querySelector<HTMLInputElement>('[data-testid="phone-text"]')!;
    field.focus();
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(document.activeElement).toBe(document.body);
  });
});

describe('writeInSheet', () => {
  it('writes the text of a button in the sheet, where iOS shows the keyboard', () => {
    const field = document.createElement('input');
    field.dataset.testid = 'phone-text';
    document.body.append(field);

    expect(writeInSheet('h1')).toBe(false);
    expect(writeInSheet('button')).toBe(true);
    expect(document.activeElement).toBe(field);

    field.remove();
    expect(writeInSheet('button')).toBe(false);
  });
});

describe('the controls sheet in the chat column', () => {
  it('paints its frame before it fills the controls', async () => {
    const bar = createRawSnippet(() => ({ render: () => '<p data-testid="heavy-controls"></p>' }));
    mounted = mount(PhoneElement, { target: document.body, props: { pick: PICK, palette: PALETTE, editing: false, advanced: undefined as never, images: [], previews: {}, onpreview: noop, onchange: noop, canUndo: false, canRedo: false, onundo: noop, onredo: noop, ontext: noop, onask: noop, onclose: noop, ondone: noop, onheight: noop, onlift: noop, onfont: noop, onstructure: noop, place: 'column' as never, bar } });
    flushSync();

    expect(document.querySelector('[data-testid="phone-element"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="heavy-controls"]')).toBeNull();

    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    flushSync();

    expect(document.querySelector('[data-testid="heavy-controls"]')).not.toBeNull();
  });
});
