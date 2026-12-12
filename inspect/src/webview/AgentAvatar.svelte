<script lang="ts">
  import PersonaAvatar from './PersonaAvatar.svelte';
  import { Idle, emblemOf } from './pixel-animals';
  import { markOf } from './ai-view';

  const BADGE_RATIO = 0.4;
  const BADGE_MIN_PX = 16;
  const LOGO_INSET_PX = 5;
  const SMALL_PX = 30;
  const SMALL_BADGE_PX = 14;

  type Props = { seed: string; provider: string; label: string; size?: number };

  let { seed, provider, label, size = 32 }: Props = $props();

  let hovered = $state(false);

  const mark = $derived(markOf(provider, label));
  const chip = $derived(size < SMALL_PX ? SMALL_BADGE_PX : Math.max(BADGE_MIN_PX, Math.round(size * BADGE_RATIO)));
  const logo = $derived(chip - LOGO_INSET_PX);
</script>

<span class="agent-avatar" role="presentation" onpointerenter={() => (hovered = true)} onpointerleave={() => (hovered = false)} style:width="{size}px" style:height="{size}px" data-testid="agent-avatar">
  <PersonaAvatar {seed} {size} index={emblemOf(seed)} idle={hovered ? Idle.On : Idle.Off} />
  <span class="chip" style:width="{chip}px" style:height="{chip}px" data-testid="provider-badge" title={mark.logo?.label ?? label}>
    {#if mark.logo}
      <svg width={logo} height={logo} viewBox={mark.logo.viewBox} fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d={mark.logo.path} /></svg>
    {:else}
      <span class="initial" style:font-size="{chip * 0.6}px">{mark.initial}</span>
    {/if}
  </span>
</span>

<style>
  .agent-avatar {
    position: relative;
    flex: none;
    display: inline-block;
  }

  .chip {
    position: absolute;
    right: -2px;
    bottom: -2px;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    line-height: 0;
    border-radius: 50%;
    border: 1.5px solid var(--ui-panel);
    background: var(--ui-input);
    color: var(--ui-text);
  }

  svg {
    display: block;
    flex: none;
  }

  .initial {
    font-weight: 600;
    line-height: 1;
  }
</style>
