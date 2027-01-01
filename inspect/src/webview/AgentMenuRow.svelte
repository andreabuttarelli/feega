<script lang="ts">
  import Eye from '@lucide/svelte/icons/eye';
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import type { AgentDef } from '../agents/agent-def';
  import { AgentState, stateOf } from '../agents/agent-state';
  import { shownDefName } from './chat-face';
  import AgentAvatar from './AgentAvatar.svelte';
  import { Badge } from './agent-badge';
  import RailTip from './RailTip.svelte';
  import { TOGGLE_TIP, Toggle } from './agent-menu';

  type Props = { def: AgentDef; asking: string | null; waiting: boolean; onopen: () => void; ontoggle: (toggle: Toggle) => void; onconfirm: () => void; oncancel: () => void };

  const AVATAR_PX = 22;

  let { def, asking, waiting, onopen, ontoggle, onconfirm, oncancel }: Props = $props();

  const state = $derived(stateOf(def));
  const off = $derived(state === AgentState.Off);
  const shown = $derived(state === AgentState.Active);
  const eyeTip = $derived(shown ? TOGGLE_TIP[Toggle.Eye].on : TOGGLE_TIP[Toggle.Eye].off);
  const powerTip = $derived(off ? TOGGLE_TIP[Toggle.Power].off : TOGGLE_TIP[Toggle.Power].on);
</script>

<div class="row" class:off class:pinned={!shown} data-testid="agent-menu-row" data-slug={def.slug} data-state={state}>
  {#if asking}
    <AgentAvatar seed={def.slug} provider={def.provider} label={def.provider} size={AVATAR_PX} badge={Badge.Hidden} />
    <p class="ask" data-testid="agent-off-warning">{asking}</p>
    <button type="button" class="solid" data-testid="agent-off-confirm" onclick={onconfirm}>Turn off</button>
    <button type="button" class="quiet" data-testid="agent-off-cancel" onclick={oncancel}>Cancel</button>
  {:else}
    <button type="button" class="open" data-nav data-testid="agent-menu-open" onclick={onopen}>
      <span class="face"><AgentAvatar seed={def.slug} provider={def.provider} label={def.provider} size={AVATAR_PX} badge={Badge.Hidden} /></span>
      <span class="name">{shownDefName(def)}</span>
      {#if waiting}<span class="ask-dot" title="Waiting for your answer"></span>{/if}
      <span class="role">{def.role}</span>
    </button>
    <span class="controls">
      <span class="slot">
        <RailTip label={eyeTip} side="bottom">
          <button type="button" class="eye" class:quiet-ctl={shown || off} disabled={off} aria-label="{eyeTip}: {shownDefName(def)}" data-testid="agent-eye" onclick={() => ontoggle(Toggle.Eye)}>
            {#if shown || off}<Eye size={14} />{:else}<EyeOff size={14} />{/if}
          </button>
        </RailTip>
      </span>
      <span class="slot">
        <RailTip label={powerTip} side="bottom">
          <button type="button" class="power" class:quiet-ctl={!off} role="switch" aria-checked={!off} aria-label="{powerTip}: {shownDefName(def)}" data-testid="agent-power" onclick={() => ontoggle(Toggle.Power)}>
            <span class="track"><span class="thumb"></span></span>
          </button>
        </RailTip>
      </span>
    </span>
  {/if}
</div>

<style>
  .row {
    position: relative;
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 36px;
    padding: 0 4px 0 8px;
    border-radius: var(--ui-radius-sm);
  }

  .row:hover,
  .row:has(:focus-visible) {
    background: var(--ui-input);
  }

  .open {
    display: flex;
    flex: 1;
    align-items: center;
    align-self: stretch;
    gap: 10px;
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .open:focus-visible {
    outline: none;
  }

  .row:has(.open:focus-visible) {
    box-shadow: inset 0 0 0 1px var(--ui-accent);
  }

  .face,
  .name {
    transition: opacity var(--ui-dur-fast);
  }

  .face {
    display: flex;
    flex: none;
  }

  .name {
    flex: none;
    max-width: 55%;
    overflow: hidden;
    font-size: var(--ui-text-sm);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .role {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: color-mix(in srgb, var(--ui-text) 50%, transparent);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row.off .face,
  .row.off .name,
  .row.off .role {
    opacity: 0.5;
  }

  .ask-dot {
    flex: none;
    width: 6px;
    height: 6px;
    margin-left: -4px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-orange);
  }

  .controls {
    position: absolute;
    top: 0;
    right: 4px;
    bottom: 0;
    display: grid;
    grid-template-columns: 28px 28px;
    align-items: center;
    gap: 2px;
    padding-left: 14px;
  }

  .slot {
    display: grid;
    place-items: center;
    width: 28px;
  }

  .row:hover .controls,
  .row:has(:focus-visible) .controls {
    background: linear-gradient(to right, transparent, var(--ui-input) 14px);
  }

  .row.pinned .role {
    padding-right: 58px;
  }

  .eye,
  .power {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
    transition: opacity var(--ui-dur-fast);
  }

  .eye:hover:not(:disabled),
  .eye:focus-visible {
    color: var(--ui-text);
  }

  .eye:disabled {
    cursor: default;
  }

  .eye:focus-visible,
  .power:focus-visible {
    outline: 1px solid var(--ui-accent);
  }

  .quiet-ctl {
    opacity: 0;
  }

  .row:hover .quiet-ctl,
  .row:has(:focus-visible) .quiet-ctl {
    opacity: 1;
  }

  .row:hover .eye:disabled,
  .row:has(:focus-visible) .eye:disabled {
    opacity: 0.35;
  }

  .track {
    position: relative;
    display: block;
    width: 22px;
    height: 12px;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-text) 55%, transparent);
    transition: background var(--ui-dur-fast);
  }

  .thumb {
    position: absolute;
    top: 2px;
    left: 12px;
    width: 8px;
    height: 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-panel);
    transition: left var(--ui-dur-fast);
  }

  .power[aria-checked='false'] .track {
    background: none;
    box-shadow: inset 0 0 0 1px var(--ui-line-strong);
  }

  .power[aria-checked='false'] .thumb {
    left: 2px;
    background: var(--ui-text-3);
  }

  .ask {
    flex: 1;
    min-width: 0;
    margin: 0;
    padding: 6px 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    line-height: 1.35;
  }

  .solid,
  .quiet {
    flex: none;
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .solid {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .quiet {
    background: none;
    color: var(--ui-text-2);
  }

  .quiet:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }
</style>
