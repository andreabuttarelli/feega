<script lang="ts">
  import { FRAME_PRESETS, customSize } from '../../../packages/boards/src/frame';
  import type { FrameSize } from '../../../packages/boards/src/frame';

  let { size, onsize }: { size: FrameSize; onsize: (size: FrameSize) => void } = $props();

  let w = $state('');
  let h = $state('');

  $effect(() => {
    w = String(size.w);
    h = String(size.h);
  });

  const apply = () => {
    const next = customSize(w, h);
    next && onsize(next);
  };
</script>

<div class="box" data-testid="frame-size">
  <span class="label">Frame size</span>
  <div class="row">
    <input type="text" inputmode="numeric" aria-label="Frame width" data-field="frame-width" bind:value={w} onchange={apply} onkeydown={(e) => e.key === 'Enter' && apply()} />
    <span>×</span>
    <input type="text" inputmode="numeric" aria-label="Frame height" data-field="frame-height" bind:value={h} onchange={apply} onkeydown={(e) => e.key === 'Enter' && apply()} />
  </div>
  <div class="presets">
    {#each FRAME_PRESETS as preset (preset.id)}
      <button type="button" data-testid="frame-size-preset" data-preset={preset.id} onclick={() => onsize({ w: preset.w, h: preset.h })}>{preset.label}</button>
    {/each}
  </div>
</div>

<style>
  .box {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border-bottom: 1px solid var(--border, #2a2a2a);
  }

  .label {
    font-weight: 600;
  }

  .row,
  .presets {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  input {
    width: 84px;
    padding: 6px 8px;
    border-radius: 8px;
    border: 1px solid var(--border, #2a2a2a);
    background: transparent;
    color: inherit;
    font: inherit;
  }

  button {
    padding: 4px 10px;
    border-radius: 999px;
    border: 1px solid var(--border, #2a2a2a);
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
</style>
