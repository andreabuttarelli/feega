<script lang="ts">
  import { ContextMenu, DropdownMenu, Tooltip } from 'bits-ui';
  import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
  import Plus from '@lucide/svelte/icons/plus';
  import type { AgentDef } from '../agents/agent-def';
  import { Reach, allows, type AgentState } from '../agents/agent-state';
  import type { FoundView } from '../agents/agent-import/found';
  import type { ChatRow } from '../messages';
  import AgentMenu from './AgentMenu.svelte';
  import { Badge } from './agent-badge';
  import { shownDefName } from './chat-face';
  import AgentAvatar from './AgentAvatar.svelte';
  import WorkingDot from './WorkingDot.svelte';
  import BackgroundIndicator from './BackgroundIndicator.svelte';
  import { Placement } from './background-kinds';
  import RailTip from './RailTip.svelte';
  import { tabCount } from './tab-badge';
  import { AgentStatus, lastTitle, statusOf, type Unread } from './agent-status';

  type Props = { defs: AgentDef[]; chats: ChatRow[]; unread: Unread; current: string | null; open?: string[]; minimised?: string[]; waiting?: string[]; onpick: (def: AgentDef) => void; onedit: (def: AgentDef) => void; onchat: (def: AgentDef) => void; onnew: () => void; onscan?: () => void; onall: () => void; swipe?: number; swipeOpen?: boolean; onswipe?: () => void; found?: FoundView[]; ignored?: FoundView[]; onimport?: (refs: string[]) => void; onskipimport?: (refs: string[]) => void; onrestore?: (refs: string[]) => void; onstate?: (slug: string, state: AgentState) => void };

  const UNREAD_CAP = 9;
  const PULSE_MS = 1600;

  let { defs, chats, unread, current, open = [], minimised = [], waiting = [], onpick, onedit, onchat, onnew, onscan = () => undefined, onall, swipe = 0, swipeOpen = false, onswipe, found = [], ignored = [], onimport = () => undefined, onskipimport = () => undefined, onrestore = () => undefined, onstate = () => undefined }: Props = $props();

  const railed = $derived(defs.filter((def) => allows(def, Reach.InRail)));

  let pulse = $state(false);
  let seen = 0;

  $effect(() => {
    if (swipe > seen && !swipeOpen) {
      pulse = true;
      setTimeout(() => (pulse = false), PULSE_MS);
    }
    seen = swipe;
  });
</script>

<Tooltip.Provider delayDuration={250}>
<div class="agents" data-testid="rail-agents">
  <BackgroundIndicator placement={Placement.Rail} />
  {#if onswipe}
    <RailTip label="Swipes" detail={swipe > 0 ? `${swipe} to review` : 'Nothing to review'}>
      <button type="button" class="agent swipe" class:on={swipeOpen} class:pulse aria-label="Swipes" data-testid="rail-swipe" onclick={onswipe}>
        <LayoutDashboard size={16} />
        {#if swipe > 0}<span class="count" data-testid="swipe-badge">{swipe}</span>{/if}
      </button>
    </RailTip>
  {/if}
  {#each railed as def (def.slug)}
    {@const status = statusOf(def.slug, chats, unread, waiting.includes(def.slug) ? def.slug : null)}
    {@const count = tabCount(unread[def.slug] ?? 0, UNREAD_CAP)}
    <ContextMenu.Root>
      <ContextMenu.Trigger>
        {#snippet child({ props })}
          <span {...props} class="tip-wrap">
            <RailTip label={shownDefName(def)} detail={lastTitle(def.slug, chats)}>
              <button type="button" class="agent" class:on={current === def.slug || open.includes(def.slug)} class:min={minimised.includes(def.slug)} data-open={open.includes(def.slug) ? '' : undefined} data-minimised={minimised.includes(def.slug) ? '' : undefined} aria-label={shownDefName(def)} data-testid="rail-agent" data-slug={def.slug} data-status={status} onclick={() => onpick(def)}>
                <AgentAvatar seed={def.slug} provider={def.provider} label={def.provider} size={16} badge={Badge.Hidden} busy={status === AgentStatus.Working} />
                {#if status === AgentStatus.Working}<span class="dot working" data-testid="agent-dot"><WorkingDot /></span>{:else if status !== AgentStatus.Idle}<span class="dot {status}" data-testid="agent-dot"></span>{/if}
                {#if count}<span class="count" data-testid="agent-unread">{count.text}</span>{/if}
              </button>
            </RailTip>
          </span>
        {/snippet}
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content class="rail-menu" data-testid="agent-menu">
          <ContextMenu.Item class="rail-menu-item" data-testid="agent-new-chat" onSelect={() => onchat(def)}>New chat</ContextMenu.Item>
          <ContextMenu.Item class="rail-menu-item" data-testid="agent-edit" onSelect={() => onedit(def)}>Edit agent</ContextMenu.Item>
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  {/each}
  <AgentMenu {defs} {chats} {found} {ignored} needsReply={waiting[0] ?? null} onopen={onpick} {onstate} {onimport} {onskipimport} {onrestore} />
  <DropdownMenu.Root>
    <DropdownMenu.Trigger>
      {#snippet child({ props })}
        <button {...props} type="button" class="add" aria-label="Add" data-testid="rail-agent-new"><Plus size={14} /></button>
      {/snippet}
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content class="rail-menu" side="right" sideOffset={8} data-testid="rail-add-menu">
        <DropdownMenu.Item class="rail-menu-item" data-testid="agent-add" onSelect={onnew}>New agent</DropdownMenu.Item>
        <DropdownMenu.Item class="rail-menu-item" data-testid="agent-scan" onSelect={onscan}>Scan for existing agents</DropdownMenu.Item>
        <DropdownMenu.Item class="rail-menu-item" data-testid="all-chats" onSelect={onall}>All chats</DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
</div>
</Tooltip.Provider>

<style>
  .agents {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    --box-fill: color-mix(in srgb, var(--ui-text) 6%, transparent);
    --box-fill-hover: color-mix(in srgb, var(--ui-text) 10%, transparent);
    width: 100%;
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--ui-divider);
  }

  .tip-wrap {
    display: inline-flex;
  }

  :global(.rail-menu) {
    z-index: 45;
    min-width: 140px;
    padding: 4px;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-panel);
    border: 1px solid var(--ui-divider);
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.35);
  }

  :global(.rail-menu-item) {
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  :global(.rail-menu-item[data-highlighted]) {
    background: var(--ui-hover);
  }

  .agent {
    position: relative;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--box-fill);
    cursor: pointer;
  }

  .agent:hover,
  .agent.on {
    background: var(--box-fill-hover);
  }

  .agent.on {
    box-shadow: inset 0 0 0 1.5px var(--ui-accent);
  }

  .agent.min {
    box-shadow: none;
    background: var(--box-fill);
  }

  .agent.min::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: -4px;
    width: 10px;
    height: 2px;
    margin-left: -5px;
    border-radius: 1px;
    background: var(--ui-accent);
  }

  .swipe,
  .swipe:hover {
    background: none;
    color: var(--ui-text-2);
  }

  .swipe:hover,
  .swipe.on {
    color: var(--ui-text);
  }

  .swipe.on {
    box-shadow: none;
  }

  .swipe.pulse {
    animation: swipe-pulse 800ms ease-in-out 2;
  }

  @keyframes swipe-pulse {
    50% {
      box-shadow: 0 0 0 5px color-mix(in srgb, var(--ui-accent) 40%, transparent);
    }
  }

  .dot {
    position: absolute;
    bottom: 1px;
    right: 1px;
    width: 7px;
    height: 7px;
    box-sizing: border-box;
    border-radius: 50%;
    border: 1.5px solid var(--ui-panel);
  }

  .count {
    position: absolute;
    top: -3px;
    right: -3px;
    min-width: 14px;
    height: 14px;
    padding: 0 3px;
    box-sizing: border-box;
    border-radius: 7px;
    background: var(--ui-accent);
    color: var(--ui-accent-text, #fff);
    font-size: 9px;
    line-height: 14px;
    text-align: center;
  }

  .dot.working {
    display: grid;
    place-items: center;
    border: 0;
    --working-dot-size: 7px;
  }

  .dot.done {
    background: var(--ui-orange, #ff7a1a);
  }

  .dot.needs-reply {
    background: transparent;
    border: 2px solid var(--ui-orange, #ff7a1a);
  }

  .add {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .add:hover {
    color: var(--ui-text);
  }
</style>
