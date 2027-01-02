import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockDesk = vi.hoisted(() => ({ bridge: undefined as { shell?: string } | undefined, desk: { state: null } }));

vi.mock('./desk-state.svelte', () => mockDesk);
vi.mock('./host', () => ({ toHost: vi.fn() }));

import SideRail from './SideRail.svelte';

const logo = createRawSnippet(() => ({ render: () => '<span></span>' }));

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

type Over = { open?: boolean; usage?: number | null; account?: string | null; onusage?: () => void; onsignin?: () => void };

const show = (over: Over = {}) => {
  mounted = mount(SideRail, {
    target: document.body,
    props: {
      open: true,
      projects: [],
      chats: [],
      currentChat: null,
      currentProject: '',
      account: 'ada@x.test',
      team: null,
      usage: 25,
      onact: vi.fn(),
      waiting: false,
      onsignin: vi.fn(),
      oncancel: vi.fn(),
      onsignout: vi.fn(),
      oninvite: null,
      onconnect: null,
      pairing: null,
      onpair: vi.fn(),
      logo,
      ...over
    }
  });
  flushSync();
};

const button = () => document.querySelector<HTMLButtonElement>('[data-testid=rail-usage]')!;
const dash = () => button().querySelectorAll('circle')[1]!.getAttribute('stroke-dasharray');
const click = (element: Element) => {
  (element as HTMLElement).click();
  flushSync();
};

describe('the usage button on the rail', () => {
  it.each([true, false])('shows the filled ring and percent when credits are known (open: %s)', (open) => {
    const onusage = vi.fn();
    const onsignin = vi.fn();
    show({ open, usage: 25, onusage, onsignin });

    expect(button().getAttribute('aria-label')).toBe('Usage 25%');
    expect(dash()).toBe('25 75');
    click(button());
    expect(onusage).toHaveBeenCalledOnce();
    expect(onsignin).not.toHaveBeenCalled();
  });

  it.each([true, false])('shows an empty ring when signed in without credits (open: %s)', (open) => {
    const onusage = vi.fn();
    const onsignin = vi.fn();
    show({ open, usage: null, account: 'ada@x.test', onusage, onsignin });

    expect(button().getAttribute('aria-label')).toBe('No Feega AI credits');
    expect(dash()).toBe('0 100');
    click(button());
    expect(onusage).toHaveBeenCalledOnce();
    expect(onsignin).not.toHaveBeenCalled();
  });

  it.each([true, false])('shows an empty ring and starts sign in with no account (open: %s)', (open) => {
    const onusage = vi.fn();
    const onsignin = vi.fn();
    show({ open, usage: null, account: null, onusage, onsignin });

    expect(button().getAttribute('aria-label')).toBe('Sign in to see your usage');
    expect(dash()).toBe('0 100');
    click(button());
    expect(onsignin).toHaveBeenCalledOnce();
    expect(onusage).not.toHaveBeenCalled();
  });
});
