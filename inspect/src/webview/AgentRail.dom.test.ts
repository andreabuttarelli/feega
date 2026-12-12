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
  mounted = mount(AgentRail, { target: document.body, props: { defs: DEFAULT_AGENTS, chats: [], unread: {}, needsReply: null, current: null, onpick, onnew, ...props } });
  flushSync();

  return { onpick, onnew };
};

const agent = (slug: string) => document.querySelector(`[data-testid="rail-agent"][data-slug="${slug}"]`) as HTMLElement;

describe('the agents in the rail', () => {
  it('shows one avatar per agent, with the provider badge, and a plus', () => {
    rail();

    expect(document.querySelectorAll('[data-testid="rail-agent"]')).toHaveLength(DEFAULT_AGENTS.length);
    expect(agent('ux-reviewer').querySelector('[data-testid="provider-badge"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="rail-agent-new"]')).not.toBeNull();
  });

  it('marks working, done and needs-reply, and nothing for an idle agent', () => {
    rail({ chats: [chat('1', 'copy-editor', true)], unread: { 'ux-reviewer': true }, needsReply: 'flow-tester' });

    expect(agent('copy-editor').dataset.status).toBe('working');
    expect(agent('ux-reviewer').dataset.status).toBe('done');
    expect(agent('flow-tester').dataset.status).toBe('needs-reply');
    expect(agent('ui-polisher').querySelector('[data-testid="agent-dot"]')).toBeNull();
  });

  it('picks an agent and asks for a new one', () => {
    const { onpick, onnew } = rail();

    agent('copy-editor').click();
    (document.querySelector('[data-testid="rail-agent-new"]') as HTMLElement).click();

    expect(onpick).toHaveBeenCalledWith(DEFAULT_AGENTS[2]);
    expect(onnew).toHaveBeenCalled();
  });
});
