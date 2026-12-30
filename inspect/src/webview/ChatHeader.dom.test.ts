import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import ChatHeader from './ChatHeader.svelte';
import { floatBar } from './float-bar.svelte';
import { Doer } from './who-working';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  floatBar.on = false;
  document.body.innerHTML = '';
});

const folder = (key: string, worker: Doer) => ({ key, label: key, route: null, title: null, doing: { worker, name: key, what: 'editing', file: 'a', at: 0 } });

function open(folders: ReturnType<typeof folder>[]) {
  floatBar.on = true;
  mounted = mount(ChatHeader, { target: document.body, props: { project: 'a very long project name that must shorten with dots', folders } });
  flushSync();

  return document.querySelector('[data-testid=chat-header]')!;
}

const buttonsOf = (header: Element) => [...header.querySelectorAll('button')];

describe('the floating window header', () => {
  it.each([[0], [1], [3]])('lays %i faces and its way back as siblings in one flex row, with no minimise', (count) => {
    const header = open(Array.from({ length: count }, (_, i) => folder(`f${i}`, i % 2 ? Doer.Agent : Doer.Feego)));

    expect(header.querySelector('[data-testid=float-shrink]')).toBeNull();
    expect(header.querySelector('[data-testid=float-back]')!.parentElement).toBe(header);
  });

  it('never nests one header button inside another', () => {
    const header = open([folder('a', Doer.Agent)]);

    buttonsOf(header).forEach((one) => expect(one.parentElement!.closest('button')).toBeNull());
  });

  it('shows no face and no letter for an agent that is working', () => {
    const header = open([folder('Agent', Doer.Agent), folder('Feego', Doer.Feego)]);

    expect(header.querySelector('[data-testid=who-faces]')).toBeNull();
    expect(header.querySelector('[data-testid=who-pop]')).toBeNull();
  });

  it('has no buttons of its own when the window is docked', () => {
    floatBar.on = false;
    mounted = mount(ChatHeader, { target: document.body, props: { project: 'proj', folders: [] } });
    flushSync();

    expect(document.querySelector('[data-testid=float-back]')).toBeNull();
  });

  it('renders the phone button right after the header logo', () => {
    floatBar.on = false;
    const logo = createRawSnippet(() => ({ render: () => '<span></span>' }));
    const phone = createRawSnippet(() => ({ render: () => '<button data-testid="rail-phone"></button>' }));
    mounted = mount(ChatHeader, { target: document.body, props: { project: 'proj', folders: [], logo, phone } });
    flushSync();

    const headerLogo = document.querySelector('[data-testid=header-logo]');
    expect(headerLogo?.nextElementSibling?.getAttribute('data-testid')).toBe('rail-phone');
  });
});
