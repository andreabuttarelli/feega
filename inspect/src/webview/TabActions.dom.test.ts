import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it } from 'vitest';
import { presence } from './header-presence.svelte';
import { Piece } from './shell-plan';
import TabActions from './TabActions.svelte';

const button = (name: string) => createRawSnippet(() => ({ render: () => `<button data-testid="${name}">${name}</button>` }));
let shown: ReturnType<typeof mount> | null = null;

afterEach(() => {
  shown && unmount(shown);
  document.body.replaceChildren();
  Object.assign(presence, { peers: [], me: null, jump: null });
});

it('shows the people in the project right before share', () => {
  Object.assign(presence, { peers: [{ userId: 'bo', name: 'Bo' }], me: { userId: 'me', initials: 'A', title: 'You', colour: '#1f5eff' }, jump: () => undefined });
  shown = mount(TabActions, { target: document.body, props: { pieces: [Piece.Share, Piece.Publish], share: button('share') } });
  flushSync();

  const order = [...document.querySelectorAll('[data-testid=tab-actions] > [data-testid]')].map((node) => node.getAttribute('data-testid'));

  expect(order).toEqual(['peer-avatars', 'share']);
});

it('keeps the publish button in the bar when the layout offers it', () => {
  shown = mount(TabActions, { target: document.body, props: { pieces: [Piece.Share, Piece.Publish], share: button('share'), publish: button('publish') } });
  flushSync();

  const order = [...document.querySelectorAll('[data-testid=tab-actions] > [data-testid]')].map((node) => node.getAttribute('data-testid'));

  expect(order).toEqual(['share', 'publish']);
});
