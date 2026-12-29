// @vitest-environment jsdom
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, it } from 'vitest';
import ChatShell from './ChatShell.svelte';
import { ColumnWidth } from './chat-layout';
import { ChatSide, freshLayout, loneView } from './pane-layout';
import { SHELL } from './shell-plan';

const empty = createRawSnippet(() => ({ render: () => '<i></i>' }));
let shown: ReturnType<typeof mount>;

function shell(widthKey: string | null, resumed: number | null = null) {
  const props = $state({ plan: SHELL, pieces: {}, width: ColumnWidth.Wanted, dragged: null as number | null, resumed, widthKey, panel: false, panelPx: 320, page: empty, pageHidden: false, projectDrawn: true, thumbing: false, side: ChatSide.Left, onside: () => {}, room: { w: 0, h: 0 }, views: { layout: freshLayout('home'), views: loneView('home'), keeps: [], headed: false, lead: 'home', holds: () => true, strip: empty, head: empty, body: empty, onlayout: () => {}, onfocus: () => {}, onplace: () => {}, canplace: () => false }, pill: empty, over: empty, dialogs: empty, floating: false, floatKey: 'f', onback: () => {} });
  shown = mount(ChatShell, { target: document.body, props });
  flushSync();

  return props;
}

const column = () => document.querySelector<HTMLElement>('[data-testid=chat-shell]')!.style.getPropertyValue('--cl-chat');

beforeEach(() => localStorage.clear());
afterEach(() => {
  unmount(shown);
  document.body.replaceChildren();
});

it('a project switch shows the other project width and writes neither', () => {
  localStorage.setItem('feega.chat.width.a', '700');
  localStorage.setItem('feega.chat.width.b', '400');
  const props = shell('a');

  props.widthKey = 'b';
  flushSync();

  expect(column()).toBe('400px');
  expect(localStorage.getItem('feega.chat.width.a')).toBe('700');
  expect(localStorage.getItem('feega.chat.width.b')).toBe('400');
});

it('loads once the name arrives', () => {
  localStorage.setItem('feega.chat.width.a', '700');
  const props = shell(null);

  props.widthKey = 'a';
  flushSync();

  expect(column()).toBe('700px');
});

it('the width the desktop restores wins over the browser copy', () => {
  localStorage.setItem('feega.chat.width.a', '700');

  shell('a', 500);

  expect(column()).toBe('500px');
});

it('measures the chat from the right edge when it sits there', () => {
  const props = shell('a');
  props.side = ChatSide.Right;
  flushSync();

  const main = document.querySelector<HTMLElement>('[data-testid=chat-shell]')!;
  main.getBoundingClientRect = () => ({ left: 0, right: 1400, width: 1400 }) as DOMRect;
  const divider = document.querySelector<HTMLElement>('[data-testid=chat-divider]')!;
  divider.setPointerCapture = () => undefined;
  divider.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
  divider.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 900 }));
  flushSync();

  expect(column()).toBe('500px');
});

it('opening the edit controls does not resize the chat', () => {
  const props = shell(null);
  const before = column();

  props.panel = true;
  flushSync();

  expect(column()).toBe(before);
});

it.each([true, false])('a dragged chat hints only at the sides (floating: %s)', (floating) => {
  const props = shell(null);
  props.floating = floating;
  flushSync();

  const main = document.querySelector<HTMLElement>('[data-testid=chat-shell]')!;
  main.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1400, width: 1400 }) as DOMRect;
  main.insertAdjacentHTML('beforeend', '<div class="head-slot"><button data-chat-grip></button></div>');
  const at = (target: EventTarget, type: string, clientX: number) => {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY: 300 }));
    flushSync();
  };
  const hint = () => document.querySelector<HTMLElement>('[data-testid=chat-landing]')?.dataset.side ?? null;

  at(document.querySelector('[data-chat-grip]')!, 'pointerdown', 100);
  at(window, 'pointermove', 700);
  expect(hint()).toBeNull();

  at(window, 'pointermove', 40);
  expect(hint()).toBe(ChatSide.Left);

  at(window, 'pointermove', 1380);
  expect(hint()).toBe(ChatSide.Right);

  at(window, 'pointerup', 700);
  expect(hint()).toBeNull();
});

it('the whole header drags a floating chat, icons and plain clicks do not', () => {
  const props = shell(null);
  props.floating = true;
  flushSync();

  const main = document.querySelector<HTMLElement>('[data-testid=chat-shell]')!;
  main.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1400, width: 1400 }) as DOMRect;
  main.insertAdjacentHTML('beforeend', '<div class="head-slot"><span class="title">chat</span><button class="icon"></button><button class="who" data-chat-agent></button></div>');
  const at = (target: EventTarget, type: string, clientX: number) => {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY: 300 }));
    flushSync();
  };
  const hint = () => document.querySelector('[data-testid=chat-landing]');

  at(document.querySelector('.head-slot .icon')!, 'pointerdown', 700);
  at(window, 'pointermove', 40);
  expect(hint()).toBeNull();
  at(window, 'pointerup', 40);

  at(document.querySelector('.head-slot .title')!, 'pointerdown', 40);
  at(window, 'pointermove', 42);
  expect(hint()).toBeNull();
  at(window, 'pointerup', 42);

  at(document.querySelector('.head-slot .title')!, 'pointerdown', 700);
  at(window, 'pointermove', 40);
  expect(hint()).not.toBeNull();
  at(window, 'pointerup', 700);

  at(document.querySelector('.head-slot .who')!, 'pointerdown', 700);
  at(window, 'pointermove', 40);
  expect(hint()).not.toBeNull();
  at(window, 'pointerup', 700);
});

it('resizing turns document selection off and restores it on pointerup and pointercancel', () => {
  shell('a');
  const divider = document.querySelector<HTMLElement>('[data-testid=chat-divider]')!;
  divider.setPointerCapture = () => undefined;

  const down = new MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 500 });
  divider.dispatchEvent(down);
  flushSync();
  expect(down.defaultPrevented).toBe(true);
  expect(document.documentElement.style.userSelect).toBe('none');

  divider.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
  flushSync();
  expect(document.documentElement.style.userSelect).toBe('');

  divider.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 500 }));
  flushSync();
  expect(document.documentElement.style.userSelect).toBe('none');

  divider.dispatchEvent(new MouseEvent('pointercancel', { bubbles: true }));
  flushSync();
  expect(document.documentElement.style.userSelect).toBe('');
});
