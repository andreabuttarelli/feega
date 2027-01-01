import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockDesk = vi.hoisted(() => ({ bridge: undefined as { shell?: string } | undefined, desk: { state: null } }));

vi.mock('./desk-state.svelte', () => mockDesk);
vi.mock('./host', () => ({ toHost: vi.fn() }));

import SideRail from './SideRail.svelte';
import { openChats } from './open-chats.svelte';
import { ChatState, type DeskChat } from './project-menu';

const SAVED = { shape: 'hexagon', color: '#ff5100', face: 'happy' };
const logo = createRawSnippet(() => ({ render: () => '<span></span>' }));

const chat = (id: string, over: Partial<DeskChat> = {}): DeskChat => ({
  project: 'shop',
  projectName: 'shop',
  icon: null,
  chat: id,
  title: id,
  agent: 'claude',
  slug: null,
  face: null,
  updatedAt: 1,
  state: ChatState.Idle,
  ...over
});

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const show = (chats: DeskChat[], open = true) => {
  mounted = mount(SideRail, { target: document.body, props: { open, projects: [], chats, currentProject: 'shop', account: 'ada@x.test', team: null, onact: vi.fn(), waiting: false, onsignin: vi.fn(), oncancel: vi.fn(), onsignout: vi.fn(), oninvite: null, onconnect: null, pairing: null, onpair: vi.fn(), logo } });
  flushSync();

  return [...document.querySelectorAll<HTMLButtonElement>('[data-testid=rail-chat]')];
};

const fire = (row: Element, type: string) => {
  row.dispatchEvent(new Event(type, { bubbles: type.startsWith('focus') }));
  flushSync();
};

const living = () => document.querySelectorAll('[data-testid=living-face]');

describe('chat faces in the sidebar', () => {
  it('mounts no living face at rest and draws the saved look', () => {
    const [row] = show([chat('one', { face: SAVED })]);

    expect(living()).toHaveLength(0);
    const mark = row!.querySelector('.mark')!;
    expect(mark.getAttribute('data-face')).toBe(SAVED.face);
    expect(mark.getAttribute('data-color')).toBe(SAVED.color);
    expect(mark.getAttribute('data-shape')).toBe(SAVED.shape);
  });

  it('keeps one face alive while pointed or focused', () => {
    const [first, second] = show([chat('one', { updatedAt: 2 }), chat('two', { updatedAt: 1 })]);
    fire(first!, 'pointerenter');
    expect(living()).toHaveLength(1);
    expect(first!.querySelector('[data-testid=living-face]')).not.toBeNull();
    fire(second!, 'pointerenter');
    expect(living()).toHaveLength(1);
    expect(second!.querySelector('[data-testid=living-face]')).not.toBeNull();
    fire(second!, 'pointerleave');
    expect(living()).toHaveLength(0);
    fire(first!, 'focusin');
    expect(first!.querySelector('[data-testid=living-face]')).not.toBeNull();
    fire(first!, 'focusout');
    expect(living()).toHaveLength(0);
  });

  it('never moves with reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const [row] = show([chat('one')], false);
    fire(row!, 'pointerenter');

    expect(living()).toHaveLength(0);
  });

  it('switches off the face of a chat already on the scene', () => {
    const stop = openChats.hold(() => [{ chat: 'two', front: () => undefined }]);
    const [, second] = show([chat('one', { updatedAt: 2 }), chat('two', { updatedAt: 1 })], false);

    expect(second!.getAttribute('aria-disabled')).toBe('true');
    expect(second!.textContent).toContain('open');
    stop();
  });
});
