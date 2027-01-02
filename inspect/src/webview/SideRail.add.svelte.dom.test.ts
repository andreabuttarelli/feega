import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockDesk = vi.hoisted(() => ({ bridge: undefined, desk: { state: null } }));

vi.mock('./desk-state.svelte', () => mockDesk);
vi.mock('./host', () => ({ toHost: vi.fn() }));

import SideRail from './SideRail.svelte';
import { toHost } from './host';
import { ToHost } from '../messages';
import type { ChatRail } from './chat-groups';
import { ChatState, DeskAct, ProjectKind, ProjectStatus, type DeskChat, type MenuProject } from './project-menu';

const logo = createRawSnippet(() => ({ render: () => '<span></span>' }));

const project = (key: string, current: boolean): MenuProject => ({ key, kind: ProjectKind.Open, name: key, status: ProjectStatus.Ready, working: false, waiting: 0, current, at: 0, icon: null });

const chat = (at: string, id: string, title: string, updatedAt: number): DeskChat => ({ project: at, projectName: at, icon: null, chat: id, title, agent: 'claude', slug: null, face: null, updatedAt: Date.now() + updatedAt, state: ChatState.Idle });

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  vi.mocked(toHost).mockClear();
});

const groupOf = (...chats: string[]): ChatRail => ({ groups: [{ id: 'pair', name: null, chats }], pins: [] });

const HERO = chat('shop', 'mine', 'Hero', 10);
const SIDE = chat('shop', 'side', 'Side', 5);
const ONE = chat('blog', 'one', 'One', 2);

const show = (chats: DeskChat[] = [HERO, SIDE, ONE], open = true, rail: ChatRail | null = null) => {
  const onact = vi.fn();
  mounted = mount(SideRail, {
    target: document.body,
    props: { open, rail, projects: [project('shop', true), project('blog', false)], chats, currentChat: 'mine', currentProject: 'shop', account: null, team: null, onact, waiting: false, onsignin: vi.fn(), oncancel: vi.fn(), onsignout: vi.fn(), oninvite: null, onconnect: null, pairing: null, onpair: vi.fn(), logo }
  });
  flushSync();

  return onact;
};

const find = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const click = (element: Element) => {
  (element as HTMLElement).click();
  flushSync();
};
const rightClick = (element: Element) => {
  element.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  flushSync();
};
const press = (element: Element, key: string, shiftKey = false) => {
  element.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }));
  flushSync();
};
const row = (id: string) => find(`[data-testid=rail-chat][data-chat=${id}]`);
const group = () => find('[data-testid=rail-group]');
const entry = (id: string) => find(`[data-testid=${id}]`);
const entries = () => all('[data-testid=rail-chat-menu] .fm-row').map((one) => one.textContent?.trim());

describe('add chat in the sidebar menu', () => {
  it('is the first entry on one agent', () => {
    const onact = show();

    rightClick(row('side'));
    expect(entries()[0]).toBe('add chat');
    click(entry('rail-chat-add'));

    expect(onact).toHaveBeenCalledWith(DeskAct.AddChat, 'shop', 'side');
    expect(find('[data-testid=rail-chat-menu]')).toBeNull();
  });

  it('adds to the group', () => {
    const onact = show(undefined, true, groupOf('mine', 'side'));

    rightClick(group());
    click(entry('rail-chat-add'));

    expect(onact).toHaveBeenCalledWith(DeskAct.AddChat, 'shop', 'mine');
  });

  it('works with the sidebar closed', () => {
    const onact = show(undefined, false);

    rightClick(row('side'));
    click(entry('rail-chat-add'));

    expect(onact).toHaveBeenCalledWith(DeskAct.AddChat, 'shop', 'side');
  });

  it('is offered on a row of another project', () => {
    const onact = show();

    rightClick(row('one'));
    expect(entries()[0]).toBe('add chat');
    click(entry('rail-chat-add'));

    expect(onact).toHaveBeenCalledWith(DeskAct.AddChat, 'blog', 'one');
  });

  it.each([
    ['ContextMenu', false],
    ['F10', true]
  ])('opens from the keyboard with %s and focuses the first entry', async (key, shift) => {
    show();

    press(row('side'), key as string, shift as boolean);
    await Promise.resolve();

    expect(document.activeElement).toBe(entry('rail-chat-add'));
  });

  it('shows an untitled chat of a group as new chat', () => {
    show([HERO, chat('shop', 'fresh', '', 20)], true, groupOf('mine', 'fresh'));

    expect(group().textContent).toContain('Hero, new chat');
  });
});

describe('rename, archive and delete in a group', () => {
  const openMember = (id: string) => {
    const { groups, pins } = groupOf('mine', 'side');
    show(undefined, true, { groups: groups.map((one) => ({ ...one, open: true })), pins });
    rightClick(find(`[data-testid=rail-group-chat][data-chat=${id}]`));
  };

  it('deletes the chat whose menu is open', () => {
    openMember('side');
    click(entry('rail-chat-delete'));

    expect(toHost).toHaveBeenCalledWith({ kind: ToHost.AiDelete, chat: 'side' });
  });

  it('offers none of them on the whole group', () => {
    show(undefined, true, groupOf('mine', 'side'));
    rightClick(group());

    expect(find('[data-testid=rail-group-menu]')).not.toBeNull();
    expect(['rename', 'archive', 'delete'].map((one) => entry(`rail-chat-${one}`))).toEqual([null, null, null]);
  });
});
