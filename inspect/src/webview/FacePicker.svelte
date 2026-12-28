<svelte:options css="injected" />

<script lang="ts">
  import { BALL, DEFAULT_FEEGO, FACE_COLORS, FEEGO_FACES, FEEGO_SEED, SHAPE_IDS, fitTransform, isDefaultFeego, shapeOf, type FeegoLook } from '../../../packages/faces/src';
  import GrainBody from '../../../packages/faces/src/GrainBody.svelte';
  import FaceFeatures from '../../../packages/faces/src/FaceFeatures.svelte';
  import { feegoFace } from './feego-face.svelte';

  type Props = { onchoose: (look: FeegoLook) => void };

  let { onchoose }: Props = $props();

  const PREVIEW_PX = 96;
  const CHOICE_PX = 22;

  const look = $derived(feegoFace.look);
</script>

{#snippet body(shape: string, face: string, size: number)}
  {@const row = shapeOf(shape)}
  <svg width={size} height={size} viewBox={`0 0 ${BALL} ${BALL}`} aria-hidden="true">
    <GrainBody shape={row.id} color={look.color} seed={FEEGO_SEED} {size} />
    <g transform={fitTransform(row)}><FaceFeatures spec={FEEGO_FACES[face]} /></g>
  </svg>
{/snippet}

<div class="picker" data-testid="face-picker">
  <div class="preview" data-testid="face-preview" data-shape={look.shape} data-color={look.color} data-face={look.face}>{@render body(look.shape, look.face, PREVIEW_PX)}</div>
  <div class="grid" role="radiogroup" aria-label="Shape">
    {#each SHAPE_IDS as shape (shape)}
      <button type="button" role="radio" class="choice" aria-checked={shape === look.shape} aria-label={shape} data-testid={`face-shape-${shape}`} onclick={() => onchoose({ ...look, shape })}>{@render body(shape, look.face, CHOICE_PX)}</button>
    {/each}
  </div>
  <div class="grid" role="radiogroup" aria-label="Colour">
    {#each FACE_COLORS as one (one.base)}
      <button type="button" role="radio" class="choice" aria-checked={one.base === look.color} aria-label={one.base} data-testid={`face-color-${one.base.slice(1)}`} onclick={() => onchoose({ ...look, color: one.base })}><span class="dot" style:background={one.base}></span></button>
    {/each}
  </div>
  <div class="grid" role="radiogroup" aria-label="Face">
    {#each Object.keys(FEEGO_FACES) as face (face)}
      <button type="button" role="radio" class="choice" aria-checked={face === look.face} aria-label={face} data-testid={`face-kind-${face}`} onclick={() => onchoose({ ...look, face })}>{@render body(look.shape, face, CHOICE_PX)}</button>
    {/each}
  </div>
  <button type="button" class="reset" data-testid="face-reset" disabled={isDefaultFeego(look)} onclick={() => onchoose(DEFAULT_FEEGO)}>Reset</button>
</div>

<style>
  .picker {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 236px;
  }

  .preview {
    display: grid;
    place-items: center;
    height: 112px;
  }

  svg {
    display: block;
    overflow: visible;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(7, 28px);
    justify-content: space-between;
    row-gap: 6px;
    padding-top: 10px;
    border-top: 1px solid var(--ui-border);
  }

  .choice {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 999px;
    background: none;
    cursor: pointer;
  }

  .choice:hover {
    background: var(--ui-hover);
  }

  .choice[aria-checked='true'] {
    border-color: #fff;
  }

  .dot {
    width: 18px;
    height: 18px;
    border-radius: 999px;
  }

  .reset {
    height: 28px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }

  .reset:disabled {
    color: var(--ui-text-3);
    cursor: default;
  }
</style>
