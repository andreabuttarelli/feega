import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import PhoneFeego from './PhoneFeego.svelte';

const LAYOUT = 760;
const KEYBOARD = 336;
const visual = () => Object.assign(new EventTarget(), { height: LAYOUT, offsetTop: 0, pageTop: 0 });
let view: ReturnType<typeof visual>;
let app: ReturnType<typeof mount>;
const slides = vi.fn();

const sheet = () => document.querySelector<HTMLElement>('[data-testid="phone-feego-sheet"]')!;
const field = () => sheet().querySelector('textarea')!;
const keyboardTo = async (height: number) => {
  view.height = height;
  view.dispatchEvent(new Event('resize'));
  await tick();
  flushSync();
};

beforeEach(() => {
  const kept = new Map<string, string>();
  view = visual();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k), clear: () => kept.clear() });
  vi.stubGlobal('visualViewport', view);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('coarse'), addEventListener: () => undefined, removeEventListener: () => undefined }));
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, get: () => LAYOUT });
  Element.prototype.animate = slides as never;
  app = mount(PhoneFeego, { target: document.body, props: { open: true, def: null, store: null, context: '', tohost: () => undefined, onsee: () => undefined, onclose: () => undefined } as never });
  flushSync();
});

afterEach(() => {
  unmount(app);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document.documentElement, 'clientHeight');
  slides.mockReset();
});

it('slides the field up instead of jumping when the keyboard is measured', async () => {
  await keyboardTo(LAYOUT - KEYBOARD);

  expect(sheet().style.bottom).toBe(`${KEYBOARD}px`);
  expect(slides.mock.calls.some(([frames]) => frames[0].transform === `translate3d(0, ${KEYBOARD}px, 0)`)).toBe(true);
});

it('rises on the tap once the keyboard height is known, and once only', async () => {
  await keyboardTo(LAYOUT - KEYBOARD);
  await keyboardTo(LAYOUT);
  slides.mockReset();

  field().dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  flushSync();
  expect(sheet().style.bottom).toBe(`${KEYBOARD}px`);
  expect(sheet().style.height).toBe(`${LAYOUT - KEYBOARD}px`);

  await keyboardTo(LAYOUT - KEYBOARD);
  expect(sheet().style.height).toBe(`${LAYOUT - KEYBOARD}px`);
  expect(slides.mock.calls.filter(([frames]) => String(frames[0]?.transform).startsWith('translate3d(0, '))).toHaveLength(1);
});

it('comes back down when no keyboard appears', async () => {
  await keyboardTo(LAYOUT - KEYBOARD);
  await keyboardTo(LAYOUT);
  vi.useFakeTimers();
  field().dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  flushSync();
  vi.advanceTimersByTime(800);
  flushSync();

  expect(sheet().style.bottom).toBe('0px');
});
