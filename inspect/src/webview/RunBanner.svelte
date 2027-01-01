<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import type { Entered } from '../host/agent-runs/entry';
  import type { RunView } from '../host/agent-runs/run-view';
  import { pending } from './pending';
  import { type BannerAction, bannerOf } from './run-banner';

  type Props = { run: RunView | null; entered: Entered | null; onaction: (action: BannerAction) => unknown; ondismiss?: () => void; dismissed?: ReadonlySet<string> };

  let { run, entered, onaction, ondismiss = () => undefined, dismissed = new Set<string>() }: Props = $props();

  const banner = $derived(bannerOf(run, entered, dismissed));
</script>

{#if banner}
  <div class="banner" data-testid="run-banner" role="status">
    <div class="words">
      <span data-testid="run-banner-text">{banner.text}</span>
      {#if banner.note}<span class="note">{banner.note}</span>{/if}
    </div>
    {#if banner.buttons.length || banner.dismissible}
      <div class="acts">
        {#each banner.buttons as { action, label } (action)}
          <button type="button" class="act" class:main={banner.main === action} data-testid="run-banner-{action}" title={label} use:pending={() => onaction(action)}>{label}</button>
        {/each}
        {#if banner.dismissible}<button type="button" class="act close" aria-label="Dismiss" title="Dismiss" data-testid="run-banner-dismiss" onclick={ondismiss}><X size={14} /></button>{/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .banner {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    min-height: 40px;
    box-sizing: border-box;
    padding: 6px 6px 6px 14px;
    border-radius: 20px;
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm, 13px);
  }

  .words {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-width: 0;
  }

  .note {
    color: var(--ui-text);
    overflow-wrap: anywhere;
  }

  .acts {
    display: flex;
    gap: 6px;
    min-width: 0;
    margin-left: auto;
  }

  .act {
    flex: 0 1 auto;
    max-width: 100%;
    overflow: hidden;
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: 999px;
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .act.close {
    display: grid;
    place-items: center;
    width: 28px;
    padding: 0;
  }

  @media (pointer: coarse) {
    .act {
      height: 40px;
      padding: 0 16px;
    }

    .act.close {
      width: 40px;
      padding: 0;
    }
  }

  .act:hover {
    background: var(--ui-input-hover);
  }

  .act.main {
    background: var(--ui-text);
    color: var(--ui-bg);
  }

  .act:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }
</style>
