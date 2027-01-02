vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToHost, type HostMessage } from '../messages';
import { NO_UPGRADE } from '../host/ai/model-upgrade';
import AiPanel from './AiPanel.svelte';
import { ai } from './ai-state.svelte';
import { placeCarry } from './place-carry.svelte';
import { liveProps } from './live-props.svelte';
import { desk } from './desk-state.svelte';
import { ProjectKind, ProjectStatus } from './project-menu';
import { OWN_NOTE, PlaceRowKind } from './chat-place';

const shell = vi.hoisted(() => ({
  place: {
    toHome: vi.fn(async () => true),
    toProject: vi.fn(async () => true),
    toFolder: vi.fn(async () => true),
    take: vi.fn(async (): Promise<unknown> => null),
    on: vi.fn(() => () => undefined),
    url: vi.fn()
  }
}));

vi.mock('./host', async () => {
  const actual = await vi.importActual<typeof import('./host')>('./host');

  return { ...actual, desktopShell: shell, toHost: vi.fn() };
});

const state = (signedIn = false) => ({
  projects: [
    { key: 'tab-1', kind: ProjectKind.Open, name: 'shop', status: ProjectStatus.Ready, working: false, waiting: 0, current: true, at: 0, icon: null },
    { key: '/work/blog', kind: ProjectKind.Recent, name: 'blog', status: ProjectStatus.Ready, working: false, waiting: 0, current: false, at: 10, icon: null }
  ],
  cloud: [],
  chats: [],
  signedIn,
  fullScreen: false,
  platform: 'darwin',
  updateReady: false
});

const home = { send: () => false, fresh: false, glows: false, face: null, rows: undefined, head: (() => undefined) as never, quiet: false, settling: false, agent: 'claude', onprovider: () => undefined };

let mounted: ReturnType<typeof mount> | null = null;
let tohost = vi.fn<(message: HostMessage) => void>();

const ready = () => {
  desk.state = state() as never;
  Object.assign(ai, {
    agents: [{ id: 'claude', label: 'Claude Code', installed: true, adapter: false, install: '' }],
    agentsHeard: true,
    listed: true,
    agent: 'claude',
    chat: 'c1',
    state: AiState.Ready,
    items: [],
    pasted: [],
    typed: '',
    configs: [],
    configsHeard: true,
    modes: [],
    mode: null,
    credits: null,
    creditsHeard: true,
    upgrade: NO_UPGRADE,
    run: false,
    queue: []
  });
  tohost = vi.fn();
};

const open = () => {
  ready();
  mounted = mount(AiPanel, { target: document.body, props: { context: null, column: true, home: home as never, placeMain: true, placeProject: 'shop', placeAtHome: false, tohost, capture: async () => null } });
  flushSync();
};

const chip = () => document.querySelector<HTMLButtonElement>('[data-testid=place-chip]');
const field = () => document.querySelector<HTMLTextAreaElement>('[data-testid=ai-input]');

const openMenu = () => {
  chip()!.click();
  flushSync();
};

const write = (text: string) => {
  const input = field()!;
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
};

beforeEach(() => {
  shell.place.toHome.mockClear();
  shell.place.toProject.mockClear();
  shell.place.toFolder.mockClear();
  shell.place.take.mockClear();
  shell.place.on.mockClear();
  shell.place.url.mockClear();
  placeCarry.draft = null;
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  desk.state = null;
  placeCarry.draft = null;
});

describe('where a new chat runs on the desktop', () => {
  it('shows the chip on the project in view and groups the menu', () => {
    open();

    expect(chip()?.textContent).toContain('shop, Mac');
    openMenu();

    expect(document.querySelector('[data-testid=place-menu]')?.textContent).toContain(OWN_NOTE);
    expect([...document.querySelectorAll('.place-label')].map((one) => one.textContent)).toEqual(['Mac', 'Feega Cloud']);
    expect([...document.querySelectorAll<HTMLElement>('[data-testid=place-row]')].map((row) => row.dataset.kind)).toEqual([
      PlaceRowKind.Free,
      PlaceRowKind.Project,
      PlaceRowKind.Project,
      PlaceRowKind.Folder,
      PlaceRowKind.SignIn
    ]);
    expect(document.querySelector('[data-testid=place-menu]')?.textContent).toContain('No project');
    expect(document.querySelector('[data-testid=place-menu]')?.textContent).toContain('blog');
    expect(document.querySelector('[data-testid=place-menu]')?.textContent).toContain('Open a folder');
  });

  it('carries the written text when choosing another project', async () => {
    open();
    write('write it in blog');
    openMenu();

    document.querySelector<HTMLButtonElement>('[data-testid=place-row][data-project="/work/blog"]')!.click();
    await Promise.resolve();
    await Promise.resolve();
    flushSync();

    expect(shell.place.toProject).toHaveBeenCalledWith('/work/blog', expect.objectContaining({ text: 'write it in blog', pictures: [], files: [], pasted: [], stills: [] }));
    expect(field()?.value).toBe('');
  });

  it('keeps a carried draft in the target chat', async () => {
    shell.place.take.mockResolvedValueOnce({ text: 'from another project', pictures: [], files: [], pasted: [], stills: [] });
    open();
    await Promise.resolve();
    flushSync();

    expect(field()?.value).toBe('from another project');
  });

  it('asks again for a draft when the home page receives its project', async () => {
    ready();
    const draft = { text: 'moved with me', pictures: [], files: [], pasted: [], stills: [] };
    shell.place.take.mockResolvedValueOnce(null);
    shell.place.take.mockResolvedValueOnce(draft);
    const props = liveProps({ context: null, column: true, home: home as never, placeMain: true, placeProject: undefined as string | undefined, placeAtHome: true, tohost, capture: async () => null });
    mounted = mount(AiPanel, { target: document.body, props });
    flushSync();
    await Promise.resolve();
    flushSync();

    props.placeAtHome = false;
    props.placeProject = '/work/blog';
    flushSync();
    await Promise.resolve();
    await Promise.resolve();
    flushSync();

    expect(shell.place.take).toHaveBeenCalledTimes(2);
    expect(field()?.value).toBe('moved with me');
  });

  it('stops listening for carried drafts when unmounted', () => {
    const stop = vi.fn();
    shell.place.on.mockReturnValueOnce(stop);
    open();
    unmount(mounted!);
    mounted = null;

    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('goes away after the first message', () => {
    open();
    write('hello');
    document.querySelector<HTMLButtonElement>('[data-testid=ai-send]')!.click();
    flushSync();

    expect(tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiSend, text: 'hello' }));
    expect(chip()).toBeNull();
  });
});
