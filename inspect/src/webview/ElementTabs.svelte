<script lang="ts">
  import { ElementTab } from './tabs';

  type Props = { value: ElementTab; issues: number; onpick: (tab: ElementTab) => void };

  let { value, issues, onpick }: Props = $props();
</script>

<div class="head">
  <div class="list" role="tablist" aria-label="Element">
    <button type="button" role="tab" class="seg" aria-selected={value === ElementTab.Style} data-state={value === ElementTab.Style ? 'active' : 'inactive'} data-testid="element-style-tab" onclick={() => onpick(ElementTab.Style)}>Style</button>
    <button type="button" role="tab" class="seg" aria-selected={value === ElementTab.Issues} data-state={value === ElementTab.Issues ? 'active' : 'inactive'} data-testid="element-issues-tab" onclick={() => onpick(ElementTab.Issues)}>Issues{#if issues}<span class="count" data-testid="element-issues-count">{issues}</span>{/if}</button>
  </div>
</div>

<style>
  .head {
    box-sizing: border-box;
    height: 40px;
    padding: 6px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .list {
    display: flex;
    align-items: center;
    gap: 2px;
    box-sizing: border-box;
    height: 28px;
    padding: 2px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
  }

  .seg {
    display: inline-flex;
    flex: 1 1 0;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .seg[data-state='active'] {
    background: var(--ui-thumb);
    color: var(--ui-thumb-ink);
    box-shadow:
      0 1px 3px rgb(0 0 0 / 0.18),
      0 0 0 0.5px rgb(0 0 0 / 0.06);
  }

  .count {
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    box-sizing: border-box;
    border-radius: var(--ui-radius-full);
    background: var(--ui-orange);
    color: var(--ui-accent-ink);
    font-size: 10px;
    font-weight: 600;
    line-height: 16px;
    text-align: center;
  }
</style>
