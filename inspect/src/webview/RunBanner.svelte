<script lang="ts">
  import type { Entered } from '../host/agent-runs/entry';
  import type { RunView } from '../host/agent-runs/run-view';
  import { pending } from './pending';
  import { BannerAction, bannerOf } from './run-banner';

  type Props = { run: RunView | null; entered: Entered | null; onaction: (action: BannerAction) => unknown };

  let { run, entered, onaction }: Props = $props();

  const banner = $derived(bannerOf(run, entered));

  const LABELS: Record<BannerAction, string> = {
    [BannerAction.Follow]: 'Follow',
    [BannerAction.Back]: 'Back to main checkout',
    [BannerAction.Apply]: 'Apply'
  };

  const PRIMARY = [BannerAction.Follow, BannerAction.Back];

  const labelOf = (action: BannerAction): string => (action === BannerAction.Apply && run?.into ? `Bring into ${run.into}` : LABELS[action]);
</script>

{#if banner}
  <div class="banner" data-testid="run-banner" role="status">
    <span class="text" data-testid="run-banner-text">{banner.text}</span>
    {#each banner.actions as action (action)}
      <button type="button" class="act" class:primary={PRIMARY.includes(action)} data-testid="run-banner-{action}" title={labelOf(action)} use:pending={() => onaction(action)}>{labelOf(action)}</button>
    {/each}
  </div>
{/if}

<style>
  .banner {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    padding: 10px 12px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    color: var(--ui-text);
    font-size: var(--ui-text-sm, 13px);
    font-weight: 600;
  }

  .text {
    flex: 1 1 auto;
    min-width: 0;
  }

  .act {
    max-width: 100%;
    overflow: hidden;
    padding: 5px 12px;
    border: 1px solid var(--ui-border);
    border-radius: var(--ui-radius-md);
    background: none;
    color: inherit;
    font: inherit;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .act.primary {
    border-color: var(--ui-accent);
    background: var(--ui-accent);
    color: var(--ui-accent-fg, #fff);
  }
</style>
