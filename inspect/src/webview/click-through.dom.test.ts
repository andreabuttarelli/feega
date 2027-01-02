// @vitest-environment jsdom
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { beforeEach, expect, it, vi } from 'vitest';
import Dialog from './Dialog.svelte';

const nothing = createRawSnippet(() => ({ render: () => '<i></i>' }));
const clicked = vi.fn();

beforeEach(() => {
  clicked.mockClear();
  vi.stubGlobal('PointerEvent', MouseEvent);
  document.body.innerHTML = '<nav data-testid="mode-rail"><button id="swipe">Swipe</button><button id="flows">Flows</button></nav><main><button id="row">A page</button></main>';
  document.querySelectorAll('button').forEach((button) => button.addEventListener('click', () => clicked(button.id)));
});

async function clickOver(id: string) {
  document.querySelector<HTMLElement>('#swipe')!.focus();
  const over = mount(Dialog, { target: document.body, props: { label: 'Inbox', testid: 'inbox-dialog', onescape: () => undefined, onclose: () => void unmount(over), children: nothing } });
  flushSync();
  const scrim = document.querySelector('.scrim')!;
  document.elementFromPoint = () => document.querySelector('.scrim') ?? document.querySelector(`#${id}`);
  scrim.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 10, clientY: 10 }));
  await new Promise((resolve) => setTimeout(resolve, 0));
}

it('closes the Inbox and presses the icon of the rail under the click', async () => {
  await clickOver('flows');

  expect(document.querySelector('[data-testid="inbox-dialog"]')).toBeNull();
  expect(clicked.mock.calls).toEqual([['flows']]);
});

it('presses like a mouse, so a menu that also answers the keyboard opens once', async () => {
  let open = false;
  const menu = document.querySelector<HTMLElement>('#flows')!;
  menu.addEventListener('pointerdown', () => (open = !open));
  menu.addEventListener('click', (event) => event.detail === 0 && (open = !open));

  await clickOver('flows');

  expect(open).toBe(true);
});

it('only closes when the click is on the icon that opened it, or outside the rail and the bars', async () => {
  await clickOver('swipe');
  await clickOver('row');

  expect(clicked).not.toHaveBeenCalled();
});
