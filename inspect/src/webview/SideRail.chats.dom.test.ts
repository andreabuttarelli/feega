import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockDesk = vi.hoisted(() => ({ bridge: undefined as { shell?: string } | undefined, desk: { state: null } }));

vi.mock('./desk-state.svelte', () => mockDesk);
vi.mock('./host', () => ({ toHost: vi.fn() }));

import SideRail from './SideRail.svelte';
import { toHost } from './host';
import { ToHost } from '../messages';
import { EMPTY_PANELS, PanelMode } from './chat-panels';
import { chatPanels } from './chat-panels-state.svelte';
import { openChats } from './open-chats.svelte';
import { ChatState, ProjectKind, ProjectStatus, type DeskChat, type MenuProject } from './project-menu';

const logo = createRawSnippet(() => ({ render: () => '<span></span>' }));

const project = (key: string, current: boolean): MenuProject => ({ key, kind: ProjectKind.Open, name: key, status: ProjectStatus.Ready, working: false, waiting: 0, current, at: 0, icon: null });

const chat = (at: string, id: string, title: string, updatedAt: number, over: Partial<DeskChat> = {}): DeskChat => ({ project: at, projectName: at, icon: null, chat: id, title, agent: 'claude', slug: null, face: null, updatedAt, state: ChatState.Idle, ...over });

let mounted: ReturnType<typeof mount> | null = null;

const holds: (() => void)[] = [];

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  holds.splice(0).forEach((stop) => stop());
  chatPanels.restore(EMPTY_PANELS, () => {});
  document.body.innerHTML = '';
  vi.mocked(toHost).mockClear();
});

const show = (chats: DeskChat[] = [chat('shop', 'mine', 'Hero', 2), chat('blog', 'other', 'Pricing', 1)], onact = vi.fn()) => {
  mounted && unmount(mounted);
  document.body.innerHTML = '';
  mounted = mount(SideRail, {
    target: document.body,
    props: { open: true, projects: [project('shop', true), project('blog', false)], chats, currentChat: 'mine', currentProject: 'shop', account: 'ada@x.test', team: null, usage: 25, onact, waiting: false, onsignin: vi.fn(), oncancel: vi.fn(), onsignout: vi.fn(), oninvite: null, onconnect: null, pairing: null, onpair: vi.fn(), logo }
  });
  flushSync();

  return onact;
};

const row = (id: string) => document.querySelector<HTMLButtonElement>(`[data-testid=rail-chat][data-chat=${id}]`)!;
const click = (element: Element) => {
  (element as HTMLElement).click();
  flushSync();
};

const context = (element: Element) => {
  element.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 80, clientY: 80 }));
  flushSync();
};

const menuItem = (id: string) => document.querySelector<HTMLButtonElement>(`[data-testid=${id}]`)!;

describe('chat actions in the sidebar', () => {
  it('offers the actions of the chats menu on rows of the project in view', () => {
    show();

    expect(row('mine').parentElement!.querySelector('[data-testid=rail-chat-more]')).not.toBeNull();
    expect(row('other').parentElement!.querySelector('[data-testid=rail-chat-more]')).toBeNull();
    expect(document.querySelector('[data-testid=rail-import]')).not.toBeNull();

    context(row('mine'));

    expect(menuItem('rail-chat-menu')).not.toBeNull();
    expect(['rail-chat-beside', 'rail-chat-rename', 'rail-chat-archive', 'rail-chat-delete'].map((id) => menuItem(id).textContent)).toEqual(['open beside', 'rename', 'archive', 'delete']);
  });

  it('renames and deletes through the host', () => {
    show();
    context(row('mine'));
    click(menuItem('rail-chat-rename'));

    const input = document.querySelector<HTMLInputElement>('[data-testid=rail-chat-rename-input]')!;
    input.value = 'New title';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    flushSync();
    expect(toHost).toHaveBeenCalledWith({ kind: ToHost.AiRename, chat: 'mine', title: 'New title' });

    context(row('mine'));
    click(menuItem('rail-chat-delete'));
    expect(toHost).toHaveBeenCalledWith({ kind: ToHost.AiDelete, chat: 'mine' });
  });

  it('archives from the row menu through the host and lists archived chats only under the archived filter', () => {
    show();
    context(row('mine'));
    click(menuItem('rail-chat-archive'));
    expect(toHost).toHaveBeenCalledWith({ kind: ToHost.AiArchive, chat: 'mine', archived: true });

    show([chat('shop', 'mine', 'Hero', 2, { archived: true }), chat('blog', 'other', 'Pricing', 1)]);
    expect(document.querySelector('[data-testid=rail-chat][data-chat=mine]')).toBeNull();

    click(document.querySelector('[data-testid=rail-filter]')!);
    const archived = [...document.querySelectorAll<HTMLButtonElement>('[data-testid=rail-filter-option]')].find((option) => option.textContent?.includes('archived'))!;
    expect(archived).not.toBeUndefined();
    click(archived);
    expect(row('mine')).not.toBeNull();

    context(row('mine'));
    expect(menuItem('rail-chat-archive').textContent).toBe('unarchive');
    click(menuItem('rail-chat-archive'));
    expect(toHost).toHaveBeenCalledWith({ kind: ToHost.AiArchive, chat: 'mine', archived: false });
  });

  it('keeps an archived chat that is working in the live list', () => {
    show([chat('shop', 'mine', 'Hero', 2, { archived: true, state: ChatState.Working })]);

    expect(row('mine')).not.toBeNull();
  });

  it('opens the chat beside from the row menu', () => {
    show();
    context(row('mine'));
    click(menuItem('rail-chat-beside'));
    expect(document.querySelector('[data-testid=rail-chat-menu]')).toBeNull();
  });

  it('marks a chat open on the scene and brings its window to the front', () => {
    const onact = show([chat('shop', 'mine', 'Hero', 2), chat('shop', 'side', 'Side', 1)]);
    const front = vi.fn();
    holds.push(openChats.hold(() => [{ chat: 'side', front }]));
    flushSync();

    expect(row('side').getAttribute('aria-disabled')).toBe('true');
    expect(row('side').textContent).toContain('open');
    expect(row('mine').getAttribute('aria-disabled')).toBe('false');
    expect(row('mine').classList.contains('current')).toBe(true);
    click(row('side'));

    expect(front).toHaveBeenCalledOnce();
    expect(onact).not.toHaveBeenCalledWith(DeskAct.Switch, 'shop', 'side');
  });

  it('brings an open chat to the front instead of opening it twice', () => {
    const front = vi.fn();
    holds.push(openChats.hold(() => [{ chat: 'side', front }]));
    const onact = show([chat('shop', 'mine', 'Hero', 2), chat('shop', 'side', 'Side', 1)]);
    const side = row('side').parentElement!;

    click(side.querySelector('[data-testid=rail-chat-row-beside]')!);
    click(side.querySelector('[data-testid=rail-chat-row-float]')!);

    expect(front).toHaveBeenCalledTimes(2);
    expect(chatPanels.layout.panels).toEqual([]);
    expect(onact).not.toHaveBeenCalled();
  });

  it('marks a chat open in another project from DeskState', () => {
    const onact = show([chat('shop', 'mine', 'Hero', 2), chat('blog', 'other', 'Pricing', 1, { open: true })]);

    expect(row('other').getAttribute('aria-disabled')).toBe('true');
    expect(row('other').textContent).toContain('open');
    click(row('other'));

    expect(onact).toHaveBeenCalledWith(DeskAct.Switch, 'blog', 'other');
  });

  it('offers open beside and float on hover for chats of the project in view', () => {
    show();
    const mine = row('mine').parentElement!;
    const other = row('other').parentElement!;

    expect(mine.querySelector('[data-testid=rail-chat-row-beside]')).not.toBeNull();
    expect(mine.querySelector('[data-testid=rail-chat-row-float]')).not.toBeNull();
    expect(other.querySelector('[data-testid=rail-chat-row-beside]')).toBeNull();
    click(mine.querySelector('[data-testid=rail-chat-row-beside]')!);
    expect(chatPanels.layout.panels[0]).toMatchObject({ chat: 'mine', mode: PanelMode.Docked });
    click(mine.querySelector('[data-testid=rail-chat-row-float]')!);
    expect(chatPanels.layout.panels[0]).toMatchObject({ chat: 'mine', mode: PanelMode.Overlay });
  });
});
