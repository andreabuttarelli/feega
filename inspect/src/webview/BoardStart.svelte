<script lang="ts">
  import { FRAME_PRESETS, type FrameSize } from '../../../packages/boards/src/frame';

  let { onpick }: { onpick: (size: FrameSize) => void } = $props();

  const TALLEST = Math.max(...FRAME_PRESETS.map((one) => one.h));
</script>

<div class="start" data-testid="board-start">
  <p>pick a size, or drop pictures here</p>
  <div class="sizes">
    {#each FRAME_PRESETS as preset (preset.id)}
      <button type="button" data-testid="board-start-size" data-preset={preset.id} onpointerdown={(event) => event.stopPropagation()} onclick={() => onpick(preset)}>
        <span class="sheet" style:aspect-ratio={`${preset.w} / ${preset.h}`} style:--tall={preset.h / TALLEST}></span>
        <span class="name">{preset.label.toLowerCase()}</span>
        <span class="size">{preset.w}×{preset.h}</span>
      </button>
    {/each}
  </div>
</div>

<style>
  .start {
    --room: min(306px, 42vh, (100cqw - 104px) / 1.75);
    container-type: inline-size;

    position: absolute;
    inset: 0 0 96px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 28px;
    pointer-events: none;
  }

  p {
    margin: 0;
    color: var(--ui-text);
    font-size: var(--sh-t16);
  }

  .sizes {
    display: flex;
    align-items: flex-end;
    gap: 28px;
  }

  button {
    display: grid;
    justify-items: start;
    gap: 2px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t14);
    text-align: left;
    pointer-events: auto;
    cursor: pointer;
  }

  .sheet {
    height: calc(var(--room) * var(--tall));
    margin-bottom: 6px;
    border: 1px solid var(--ui-line-strong, var(--ui-line));
    border-radius: 3px;
    background: var(--sh-raised, var(--ui-panel));
  }

  button:hover .sheet,
  button:focus-visible .sheet {
    border-color: var(--ui-accent);
  }

  button:focus-visible {
    outline: none;
  }

  button:focus-visible .sheet {
    box-shadow: 0 0 0 2px var(--ui-accent);
  }

  .size {
    color: var(--ui-text-3, var(--ui-text-2));
    font-size: var(--sh-t13, 12px);
  }
</style>
