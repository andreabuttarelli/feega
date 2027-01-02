import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockDesk = vi.hoisted(() => ({ bridge: undefined as { shell?: string } | undefined, desk: { state: null } }));

vi.mock('./desk-state.svelte', () => mockDesk);
vi.mock('./host', () => ({ toHost: vi.fn() }));

import SideRail from './SideRail.svelte';
import { toHost } from './host';
import { ToHost } from '../messages';
import { EMPTY_PANELS } from './chat-panels';
import { chatPanels } from './chat-panels-state.svelte';
import { ChatState, DeskAct, ProjectKind, ProjectStatus, type DeskChat, type MenuProject } from './project-menu';

const logo = createRawSnippet(() => ({ render: () => '<span></span>' }));
const project = (key: string, current: boolean): MenuProject => ({ key, kind: ProjectKind.Open, name: key, status: ProjectStatus.Ready, working: false, waiting: 0, current, at: 0, icon: null });
const NOW = Date.now();
const chat = (projectKey: string, id: string, title: string, at: number, over: Partial<DeskChat> = {}): DeskChat => ({ project: projectKey, projectName: projectKey, icon: null, chat: id, title, agent: 'claude', slug: null, face: null, updatedAt: NOW - at * 1000, state: ChatState.Idle, ...over });
const far = (online: boolean, over: Partial<DeskChat> = {}): DeskChat => chat('abcdef', 'c2', 'Pricing', 2, { projectName: 'blog', computer: { id: 'h1', name: 'Studio Mac', online, remote: 'away:abcdef:c2' }, ...over });

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  chatPanels.restore(EMPTY_PANELS, () => {});
  document.body.innerHTML = '';
  vi.mocked(toHost).mockClear();
});

const show = (over: { chats?: DeskChat[]; currentChat?: string | null; rail?: { groups: { id: string; name: string | null; chats: string[] }[]; pins: string[] }; onact?: ReturnType<typeof vi.fn> } = {}) => {
  const onact = over.onact ?? vi.fn();
  const props = $state({
    open: true,
    projects: [project('shop', true), project('abcdef', false)],
    chats: over.chats ?? [chat('shop', 'mine', 'Hero', 1), far(true)],
    rail: over.rail ?? { groups: [], pins: [] },
    currentChat: over.currentChat === undefined ? 'far:h1:away:abcdef:c2' : over.currentChat,
    currentProject: 'shop',
    account: 'ada@x.test',
    team: null,
    onact,
    onnewchat: vi.fn(),
    waiting: false,
    onsignin: vi.fn(),
    oncancel: vi.fn(),
    onsignout: vi.fn(),
    oninvite: null,
    onconnect: null,
    pairing: null,
    onpair: vi.fn(),
    logo
  });
  mounted = mount(SideRail, { target: document.body, props });
  flushSync();

  return { props, onact };
};

const row = (id: string) => document.querySelector<HTMLButtonElement>(`[data-testid=rail-chat][data-chat=${id}]`)!;
const rowWrap = (id: string) => document.querySelector<HTMLElement>(`[data-testid=rail-chat-row][data-row-id=${id}]`)!;
const menuItem = (id: string) => document.querySelector<HTMLButtonElement>(`[data-testid=${id}]`);
const click = (element: Element) => {
  (element as HTMLElement).click();
  flushSync();
};
const context = (element: Element) => {
  element.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 80, clientY: 80 }));
  flushSync();
};

describe('rows of another computer in the sidebar', () => {
  it('says the project and the computer name, and no project when it has none', () => {
    show({ chats: [chat('shop', 'mine', 'Hero', 1), far(true), far(true, { chat: 'c3', title: 'Free', projectKey: undefined, project: 'h1', projectName: '', computer: { id: 'h1', name: 'Studio Mac', online: true, remote: 'c3' } })] });

    expect(row('c2').textContent).toContain('blog, Studio Mac');
    expect(row('c3').textContent).toContain('no project, Studio Mac');
  });

  it('lights up the far row when its far id is the open chat', () => {
    show();

    expect(row('c2').getAttribute('aria-current')).toBe('true');
    expect(row('mine').getAttribute('aria-current')).toBe('false');
  });

  it('dims the row of a computer that is off but keeps it clickable', () => {
    const { onact } = show({ chats: [chat('shop', 'mine', 'Hero', 1), far(false)], currentChat: 'mine' });

    expect(rowWrap('c2').classList.contains('off')).toBe(true);
    expect(row('c2').getAttribute('aria-disabled')).toBeNull();
    click(row('c2'));
    expect(onact).toHaveBeenCalledWith(DeskAct.Switch, 'abcdef', 'c2');
  });

  it('sends rename and delete of a far row to its far id and offers no archive', () => {
    show({ currentChat: 'mine' });
    context(row('c2'));

    expect(menuItem('rail-chat-rename')).not.toBeNull();
    expect(menuItem('rail-chat-delete')).not.toBeNull();
    expect(menuItem('rail-chat-archive')).toBeNull();

    click(menuItem('rail-chat-rename')!);
    const input = document.querySelector<HTMLInputElement>('[data-testid=rail-chat-rename-input]')!;
    input.value = 'New title';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    flushSync();
    expect(toHost).toHaveBeenCalledWith({ kind: ToHost.AiRename, chat: 'far:h1:away:abcdef:c2', title: 'New title' });

    context(row('c2'));
    click(menuItem('rail-chat-delete')!);
    expect(toHost).toHaveBeenCalledWith({ kind: ToHost.AiDelete, chat: 'far:h1:away:abcdef:c2' });
  });

  it('opens a mixed group with the far chat in its pane without switching project', () => {
    const { onact } = show({
      currentChat: 'mine',
      chats: [chat('shop', 'mine', 'Hero', 3), chat('shop', 'side', 'Side', 1), far(true, { updatedAt: NOW - 2000 })],
      rail: { groups: [{ id: 'g1', name: 'Pair', chats: ['mine', 'c2'] }], pins: [] }
    });

    click(document.querySelector('[data-testid=rail-group]')!);

    expect(chatPanels.layout.panels.map((panel) => panel.chat)).toEqual(['far:h1:away:abcdef:c2']);
    expect(onact).not.toHaveBeenCalled();
  });

  it('opens a group led by a far chat through the far id without opening its project', () => {
    const { onact } = show({
      currentChat: 'side',
      chats: [chat('shop', 'mine', 'Hero', 1), chat('shop', 'side', 'Side', 2), far(true, { updatedAt: NOW })],
      rail: { groups: [{ id: 'g1', name: 'Pair', chats: ['mine', 'c2'] }], pins: [] }
    });

    click(document.querySelector('[data-testid=rail-group]')!);

    expect(onact).toHaveBeenCalledWith(DeskAct.Switch, 'abcdef', 'c2');
    expect(onact).not.toHaveBeenCalledWith(DeskAct.Switch, 'shop', expect.anything());
    expect(chatPanels.layout.panels.map((panel) => panel.chat)).toEqual(['mine']);
  });
});
