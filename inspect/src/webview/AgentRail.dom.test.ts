import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_AGENTS } from '../agents/agent-def';
import AgentRail from './AgentRail.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const chat = (id: string, slug: string, running: boolean) => ({ id, agent: 'claude' as never, slug, title: 'Shorten hero', updatedAt: 1, running });

const rail = (props: Partial<Parameters<typeof mount<typeof AgentRail>>[1]['props']> = {}) => {
  const onpick = vi.fn();
  const onnew = vi.fn();
  const onedit = vi.fn();
  const onchat = vi.fn();
  const onall = vi.fn();
  mounted = mount(AgentRail, { target: document.body, props: { defs: DEFAULT_AGENTS, chats: [], unread: {}, current: null, onpick, onedit, onchat, onnew, onall, ...props } });
  flushSync();

  return { onpick, onnew, onedit, onall };
};

const agent = (slug: string) => document.querySelector(`[data-testid="rail-agent"][data-slug="${slug}"]`) as HTMLElement;

describe('the faces in the rail', () => {
  const FIVE_SECONDS_MS = 5000;

  const framesAsked = async (chats: ReturnType<typeof chat>[]) => {
    vi.useFakeTimers();
    const asked = vi.spyOn(window, 'requestAnimationFrame');
    rail({ chats });
    await vi.advanceTimersByTimeAsync(FIVE_SECONDS_MS);
    const count = asked.mock.calls.length;
    asked.mockRestore();
    vi.useRealTimers();

    return count;
  };

  it('hold still while no agent is working', async () => {
    expect(await framesAsked([])).toBe(0);
  });

  it('move for the agent that is working', async () => {
    expect(await framesAsked([chat('1', 'seo-geo', true)])).toBeGreaterThan(0);
  });
});

describe('the agents in the rail', () => {
  it('shows one avatar per agent, without a provider badge, and a plus', () => {
    rail();

    expect(document.querySelectorAll('[data-testid="rail-agent"]')).toHaveLength(DEFAULT_AGENTS.length);
    expect(agent('developer').querySelector('[data-testid="provider-badge"]')).toBeNull();
    expect(document.querySelector('[data-testid="rail-agent-new"]')).not.toBeNull();
  });

  it('marks working, done and needs-reply, and nothing for an idle agent', () => {
    rail({ chats: [chat('1', 'seo-geo', true)], unread: { developer: 1 }, waiting: ['growth'] });

    expect(agent('seo-geo').dataset.status).toBe('working');
    expect(agent('seo-geo').querySelector('[data-testid="working-dot"]')).not.toBeNull();
    expect(agent('developer').querySelector('[data-testid="working-dot"]')).toBeNull();
    expect(agent('developer').dataset.status).toBe('done');
    expect(agent('growth').dataset.status).toBe('needs-reply');
    expect(agent('designer').querySelector('[data-testid="agent-dot"]')).toBeNull();
  });

  it('picks an agent', () => {
    const { onpick } = rail();

    agent('seo-geo').click();

    expect(onpick).toHaveBeenCalledWith(DEFAULT_AGENTS[2]);
  });

  it('marks the agents whose chat is open in a docked column', () => {
    rail({ open: [DEFAULT_AGENTS[0].slug] });

    const marked = [...document.querySelectorAll('[data-testid="rail-agent"][data-open]')].map((el) => el.getAttribute('data-slug'));

    expect(marked).toEqual([DEFAULT_AGENTS[0].slug]);
  });

  it('counts unread on the avatar and caps it at 9+', () => {
    rail({ unread: { developer: 3, growth: 12 } });

    expect(agent('developer').querySelector('[data-testid="agent-unread"]')?.textContent).toBe('3');
    expect(agent('growth').querySelector('[data-testid="agent-unread"]')?.textContent).toBe('9+');
    expect(agent('designer').querySelector('[data-testid="agent-unread"]')).toBeNull();
  });
});

