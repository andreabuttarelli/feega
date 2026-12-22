<svelte:options css="injected" />

<script lang="ts">
  import PersonaAvatar from './PersonaAvatar.svelte';
  import { Idle } from './avatar-motion';
  import { Badge } from './agent-badge';
  import { markOf } from './ai-view';

  const BADGE_RATIO = 0.4;
  const BADGE_MIN_PX = 11;
  const LOGO_INSET_PX = 4;

  type Props = { seed: string; provider: string; label: string; size?: number; badge?: Badge; alive?: boolean; busy?: boolean; react?: string; still?: boolean };

  let { seed, provider, label, size = 32, badge = Badge.Shown, alive = false, busy = false, react, still = false }: Props = $props();

  const mark = $derived(markOf(provider, label));
  const chip = $derived(Math.max(BADGE_MIN_PX, Math.round(size * BADGE_RATIO)));
  const logo = $derived(chip - LOGO_INSET_PX);
</script>

<span class="agent-avatar" style:width="{size}px" style:height="{size}px" data-testid="agent-avatar">
  <PersonaAvatar {seed} {size} {busy} {react} idle={still ? Idle.Off : alive ? Idle.Alive : Idle.On} />
  {#if badge === Badge.Shown}
    <span class="chip" style:width="{chip}px" style:height="{chip}px" data-testid="provider-badge" title={mark.logo?.label ?? label}>
      {#if mark.logo}
        <svg width={logo} height={logo} viewBox={mark.logo.viewBox} fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d={mark.logo.path} /></svg>
      {:else}
        <span class="initial" style:font-size="{chip * 0.6}px">{mark.initial}</span>
      {/if}
    </span>
  {/if}
</span>

<style>
  .agent-avatar {
    position: relative;
    flex: none;
    display: inline-block;
  }

  .chip {
    position: absolute;
    right: 0;
    bottom: 0;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    line-height: 0;
    border-radius: 50%;
    border: 1px solid var(--ui-panel);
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
