<script lang="ts">
  import { MIN_AREA_PX, type ComponentSpec } from '../../../packages/boards/src/component';
  import type { Item } from '../../../packages/boards/src/model';
  import { fixSide, hugArea } from './board-area.svelte';

  type Props = { board: string; item: Item; spec: ComponentSpec };

  let { board, item, spec }: Props = $props();

  const sides = $derived([
    { key: 'w' as const, label: 'W', value: Math.round(item.w), fixed: spec.area?.w !== undefined },
    { key: 'h' as const, label: 'H', value: Math.round(item.h), fixed: spec.area?.h !== undefined }
  ]);

  function typed(key: 'w' | 'h', e: Event) {
    const value = Math.round(Number((e.currentTarget as HTMLInputElement).value));
    value >= MIN_AREA_PX && fixSide(board, item, key, value);
  }

  const toggled = (key: 'w' | 'h', fixed: boolean) => (fixed ? hugArea(board, item, { w: key === 'w', h: key === 'h' }) : fixSide(board, item, key, Math.round(key === 'w' ? item.w : item.h)));
</script>

<div class="area" data-testid="component-area">
  {#each sides as side (side.key)}
    <div class="field">
      <label for={`area-${side.key}`}>{side.label}</label>
      <input id={`area-${side.key}`} type="text" inputmode="numeric" data-testid={`area-${side.key}`} value={side.value} onchange={(e) => typed(side.key, e)} />
      <button type="button" class="mode" class:on={side.fixed} aria-pressed={side.fixed} data-testid={`area-${side.key}-mode`} title={side.fixed ? 'Fixed: click to hug the content' : 'Hug: click to fix this size'} onclick={() => toggled(side.key, side.fixed)}>{side.fixed ? 'Fixed' : 'Hug'}</button>
    </div>
  {/each}
</div>

<style>
  .area {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 6px 12px;
  }

  .field {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  label {
    width: 16px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  input {
    width: 72px;
    height: 24px;
    padding: 0 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .mode {
    height: 24px;
    padding: 0 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
  }

  .mode.on {
    background: var(--ui-input);
    color: var(--ui-text);
  }
</style>
