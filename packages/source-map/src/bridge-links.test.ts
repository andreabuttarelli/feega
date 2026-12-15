import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { installBridge } from './bridge.js';

function card(mode: string) {
  const win = new JSDOM('<body><a href="/elsewhere" data-feega-src="Card.svelte:1:1"><div data-feega-src="Card.svelte:2:3"><h2 data-feega-src="Card.svelte:3:5">Ibiza</h2></div></a></body>', { url: 'http://localhost/' }).window;
  installBridge(win as unknown as Window);
  const parent = { postMessage: () => undefined };
  win.dispatchEvent(new win.MessageEvent('message', { data: { type: 'feega:mode', mode }, source: parent as unknown as Window }));

  return { win, title: win.document.querySelector('h2')! };
}

const clicked = (win: Window, element: Element) => {
  const click = new win.MouseEvent('click', { bubbles: true, cancelable: true });
  element.dispatchEvent(click);

  return click.defaultPrevented;
};

describe('a card that is one big link', () => {
  it('does not open the link when its text is clicked in design mode', () => {
    const { win, title } = card('design');

    expect(clicked(win as unknown as Window, title)).toBe(true);
  });

  it('opens the link in navigate mode', () => {
    const { win, title } = card('navigate');

    expect(clicked(win as unknown as Window, title)).toBe(false);
  });
});
