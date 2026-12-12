import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { OUTLINE, OUTLINED } from './outline.js';
import { installBridge } from './bridge.js';

function bridged(body: string) {
  const win = new JSDOM(`<!doctype html><title>Home</title><body>${body}</body>`, { url: 'http://localhost:5173/', pretendToBeVisual: true }).window as unknown as Window & Record<string, any>;
  const sent: Record<string, any>[] = [];
  installBridge(win, { emit: (message: Record<string, unknown>) => sent.push(message) });

  return { win, sent, send: (data: Record<string, unknown>) => win.dispatchEvent(new win.MessageEvent('message', { data })) };
}

describe('the bridge answers an outline request', () => {
  it('with the visible elements of the page, capped', () => {
    const { win, sent, send } = bridged('<h1 id="t" data-feega-src="src/Hero.svelte:3:1">Hello</h1><p id="p">Body</p>');
    for (const id of ['t', 'p']) {
      win.document.getElementById(id)!.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 20, right: 100, bottom: 20, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    }

    send({ type: OUTLINE, cap: 1 });

    const answer = sent.find((m) => m.type === OUTLINED)!;
    expect(answer.outline.elements.map((e: { text: string; src: string }) => [e.text, e.src])).toEqual([['Hello', 'src/Hero.svelte:3:1']]);
    expect(answer.outline.omitted).toBe(1);
  });
});
