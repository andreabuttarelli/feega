<script lang="ts">
  import { SIDE_TABS, type SideTab } from './chat-layout';

  type Props = { tab: SideTab; route: string; onpick: (tab: SideTab) => void };

  let { tab, route, onpick }: Props = $props();
</script>

<div class="side-tabs" role="tablist" aria-label="Right side" data-testid="side-tabs">
  {#each SIDE_TABS as one (one)}
    <button type="button" role="tab" aria-selected={tab === one} class:on={tab === one} data-testid="side-tab" onclick={() => onpick(one)}>{one}</button>
  {/each}
  <span class="route" data-testid="side-route">{route}</span>
</div>

<style>
  .side-tabs {
    display: flex;
    align-items: center;
    grid-column: 3;
    grid-row: 1;
    gap: 6px;
    padding: 12px 20px 4px 12px;
  }

  button {
    padding: 8px 15px;
    border: 0;
    border-radius: 19px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 15.5px;
    font-weight: 500;
    cursor: pointer;
  }

  button:hover {
    color: var(--ui-text);
  }

  button.on {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .route {
    margin-left: auto;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 14px;
    color: var(--ui-text-3);
  }
</style>
