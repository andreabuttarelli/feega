import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockDesk = vi.hoisted(() => ({ bridge: undefined as { shell?: string } | undefined, desk: { state: null } }));

vi.mock('./desk-state.svelte', () => mockDesk);
vi.mock('./host', () => ({ toHost: vi.fn() }));

import SideRail from './SideRail.svelte';
import { UsageTone, type UsageRing } from './usage-view';

const logo = createRawSnippet(() => ({ render: () => '<span></span>' }));

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const NOTHING: UsageRing = { percent: null, tone: UsageTone.Neutral, shares: [] };
const QUARTER: UsageRing = { percent: 25, tone: UsageTone.Ok, shares: [{ label: 'Feega', percent: 25 }] };

type Over = { open?: boolean; ring?: UsageRing | null; account?: string | null; onusage?: () => void; onsignin?: () => void };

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
      ring: QUARTER,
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
  it.each([true, false])('fills the ring with the fullest share and names them (open: %s)', (open) => {
    const onusage = vi.fn();
    show({ open, onusage });

    expect(button().getAttribute('aria-label')).toBe('Usage. Feega 25%');
    expect(button().getAttribute('aria-haspopup')).toBe('dialog');
    expect(button().dataset.tone).toBe(UsageTone.Ok);
    expect(dash()).toBe('25 75');
    click(button());
    expect(onusage).toHaveBeenCalledOnce();
  });

  it.each([true, false])('stays when signed out and opens the panel, not sign in (open: %s)', (open) => {
    const onusage = vi.fn();
    const onsignin = vi.fn();
    show({ open, ring: NOTHING, account: null, onusage, onsignin });

    expect(button().getAttribute('aria-label')).toBe('Usage');
    expect(dash()).toBe('0 100');
    click(button());
    expect(onusage).toHaveBeenCalledOnce();
    expect(onsignin).not.toHaveBeenCalled();
  });

  it('is not there for a visitor', () => {
    show({ ring: null });

    expect(button()).toBeNull();
  });
});
