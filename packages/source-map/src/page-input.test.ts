import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { pageInput } from './page-input.js';

const QUIET_MS = 400;

type Sent = { kind: string; x?: number; y?: number };

function pageWith(body: string) {
  const win = new JSDOM(`<body>${body}</body>`, { pretendToBeVisual: true }).window;
  Object.assign(win.document, { elementFromPoint: () => win.document.body, elementsFromPoint: () => [win.document.body] });
  const sent: Sent[] = [];
  const input = pageInput(win as unknown as Window, { send: (message: Sent) => sent.push(message), onscroll: () => undefined, accept: () => true });
  input.turn(true);
  const fire = (type: string, init: MouseEventInit = {}) => {
    const Kind = type === 'wheel' ? win.WheelEvent : win.MouseEvent;
    const event = new Kind(type, { bubbles: true, cancelable: true, ...init });
    win.document.querySelector('#at')!.dispatchEvent(event);

    return event;
  };
  const kinds = () => sent.map((one) => one.kind);

  return { win, sent, input, fire, kinds };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('the page gives its input to the editor', () => {
  it('scrolls by itself: a wheel is not prevented and sends nothing', () => {
    const { fire, sent } = pageWith('<p id="at">hi</p>');

    const wheel = fire('wheel', { clientX: 5, clientY: 5 });

    expect(wheel.defaultPrevented).toBe(false);
    expect(sent).toEqual([]);
  });

  it('forwards a pinch or a Cmd wheel, so the editor can zoom', () => {
    const { fire, kinds } = pageWith('<p id="at">hi</p>');

    fire('wheel', { ctrlKey: true });
    fire('wheel', { metaKey: true });

    expect(kinds()).toEqual(['wheel', 'wheel']);
  });

  it('forwards a WebKit trackpad pinch and keeps the page from zooming', () => {
    const { win, sent } = pageWith('<p id="at">hi</p>');
    const pinch = Object.assign(new win.Event('gesturechange', { bubbles: true, cancelable: true }), { scale: 1.5, clientX: 5, clientY: 6 });

    win.document.querySelector('#at')!.dispatchEvent(pinch);

    expect(sent).toMatchObject([{ kind: 'gesturechange', scale: 1.5, x: 5, y: 6 }]);
    expect(pinch.defaultPrevented).toBe(true);
  });

  it('keeps clicks away from the page and forwards them', () => {
    const { win, fire, sent } = pageWith('<button id="at">Buy</button>');
    const clicked = vi.fn();
    win.document.querySelector('#at')!.addEventListener('click', clicked);

    const click = fire('click', { clientX: 12, clientY: 34 });

    expect(clicked).not.toHaveBeenCalled();
    expect(click.defaultPrevented).toBe(true);
    expect(sent).toMatchObject([{ kind: 'click', x: 12, y: 34 }]);
  });

  it('sends one move per frame, the latest, before a press', () => {
    const { fire, sent } = pageWith('<p id="at">hi</p>');

    fire('pointermove', { clientX: 1, clientY: 1 });
    fire('pointermove', { clientX: 9, clientY: 9 });
    fire('pointerdown', { clientX: 9, clientY: 9, buttons: 1 });

    expect(sent).toMatchObject([{ kind: 'pointermove', x: 9 }, { kind: 'pointerdown', x: 9 }]);
  });

  it('holds moves while the page scrolls and sends the last one after', async () => {
    const { win, fire, kinds } = pageWith('<p id="at">hi</p>');

    fire('wheel');
    win.dispatchEvent(new win.Event('scroll'));
    fire('pointermove', { clientX: 3, clientY: 3 });
    await wait(60);
    expect(kinds()).toEqual(['scrollstart']);

    await wait(QUIET_MS);
    expect(kinds()).toEqual(['scrollstart', 'scrollend', 'pointermove']);
  });

  it('ignores a page that scrolls by its own script', () => {
    const { win, sent } = pageWith('<p id="at">hi</p>');

    win.dispatchEvent(new win.Event('scroll'));

    expect(sent).toEqual([]);
  });

  it('gives everything back to the page when turned off', () => {
    const { win, input, fire, sent } = pageWith('<button id="at">Buy</button>');
    const clicked = vi.fn();
    win.document.querySelector('#at')!.addEventListener('click', clicked);

    input.turn(false);
    fire('click');

    expect(clicked).toHaveBeenCalledOnce();
    expect(sent).toEqual([]);
    expect(win.document.querySelector('[data-feega-cover]')).toBeNull();
  });
});
