import { JSDOM } from 'jsdom';
import { expect, it } from 'vitest';
import { installBridge } from './bridge.js';

const ROOM = '#feega-room';

it('gives the page room to scroll past its end, and takes it back', () => {
  const win = new JSDOM('<body><p>Last line</p></body>').window;
  installBridge(win as unknown as Window);
  const send = (px: number) => win.dispatchEvent(new win.MessageEvent('message', { data: { type: 'feega:room', px }, source: win as unknown as Window }));
  send(300);
  send(420);

  expect(win.document.querySelectorAll(ROOM)).toHaveLength(1);
  expect(win.document.querySelector(ROOM)!.textContent).toContain('height:420px');

  send(0);

  expect(win.document.querySelector(ROOM)).toBeNull();
});
