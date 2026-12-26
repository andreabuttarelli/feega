import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import PhoneFeego from './PhoneFeego.svelte';

afterEach(() => vi.unstubAllGlobals());

it('keeps the top of the chat on the screen when iOS scrolls for the keyboard', () => {
  const scrollTo = vi.fn();
  vi.stubGlobal('scrollTo', scrollTo);
  vi.stubGlobal('innerHeight', 539);
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(874);
  vi.stubGlobal('scrollY', 335);
  vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), { height: 539, offsetTop: 335, pageTop: 335 }));
  const app = mount(PhoneFeego, { target: document.body, props: { open: true, def: { slug: 'feego', name: 'Feego' }, store: null, onsee: () => undefined, onclose: () => undefined } as never });
  flushSync();
  const sheet = document.querySelector<HTMLElement>('[data-testid="phone-feego-sheet"]')!;

  expect(sheet.style.bottom).toBe('335px');
  expect(scrollTo).toHaveBeenCalledWith(0, 0);

  unmount(app);
  vi.restoreAllMocks();
});
