<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { CardKind } from '../../../../packages/swipe-model/src';
  import { choiceCard, closeChoices, pickOption } from './choices.svelte';

  const SWIPE_PX = 60;
  const PAGE_WIDTH = 1280;
  const CANVAS_GAP = 24;

  const card = $derived(choiceCard());
  const preview = $derived(card?.preview.kind === CardKind.Choice ? card.preview : null);
  const options = $derived(preview?.options ?? []);

  let at = $state(0);
  let from = $state<number | null>(null);
  let stageWidth = $state(PAGE_WIDTH);
  let stageHeight = $state(0);
  let deck = $state<HTMLElement | null>(null);
  let canvasLeft = $state(0);

  const place = () => deck && (canvasLeft = deck.getBoundingClientRect().right + CANVAS_GAP);

  const option = $derived(options[at] ?? null);

  $effect(() => {
    void card?.id;
    at = 0;
  });

  $effect(() => {
    void deck;
    place();
  });

  function toBody(node: HTMLElement) {
    document.body.appendChild(node);

    return { destroy: () => node.remove() };
  }

  const step = (by: number) => (at = (at + by + options.length) % options.length);

  function release(event: PointerEvent) {
    const moved = from === null ? 0 : event.clientX - from;
    from = null;
    Math.abs(moved) >= SWIPE_PX && step(moved < 0 ? 1 : -1);
  }

  function keys(event: KeyboardEvent) {
    event.key === 'ArrowRight' && step(1);
    event.key === 'ArrowLeft' && step(-1);
    event.key === 'Enter' && option && pickOption(option.id);
  }
</script>

<svelte:window onkeydown={keys} onresize={place} />

{#if preview && option}
  <article class="choice" bind:this={deck} data-testid="choice-deck">
    <header>
      <h2>{preview.question}</h2>
      <span data-testid="choice-progress">{at + 1} of {options.length}</span>
      <button type="button" class="x" aria-label="Close" data-testid="choice-close" onclick={closeChoices}><X size={16} /></button>
    </header>

    <div class="stage" role="presentation" bind:clientWidth={stageWidth} bind:clientHeight={stageHeight} onpointerdown={(event) => (from = event.clientX)} onpointerup={release} onpointercancel={() => (from = null)}>
      {#if option.page}
        <iframe srcdoc={option.page} title={option.label} sandbox="" tabindex="-1" style:transform="scale({stageWidth / PAGE_WIDTH})" style:height="{stageHeight / (stageWidth / PAGE_WIDTH)}px" data-testid="choice-page"></iframe>
      {:else}
        <img src={option.picture} alt={option.label} draggable="false" data-testid="choice-picture" />
      {/if}
    </div>
    <p class="label" data-testid="choice-label">{option.label}</p>

    {#if option.page}
      {#key option.id}
        <iframe class="canvas" srcdoc={option.page} title="{option.label} at full size" sandbox="" tabindex="-1" use:toBody style:left="{canvasLeft}px" style:width="calc(100vw - {canvasLeft}px - 12px)" style:height="calc(100vh - 24px)" data-testid="choice-canvas"></iframe>
      {/key}
    {/if}

    <div class="actions">
      <button type="button" class="round" aria-label="Previous" data-testid="choice-prev" onclick={() => step(-1)}><ChevronLeft size={18} /></button>
      <button type="button" class="yes" data-testid="choice-pick" onclick={() => pickOption(option.id)}>this one</button>
      <button type="button" class="round" aria-label="Next" data-testid="choice-next" onclick={() => step(1)}><ChevronRight size={18} /></button>
    </div>
  </article>
{/if}

<style>
  .choice {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
    padding: 16px;
  }

  header {
    display: flex;
    gap: 10px;
    align-items: center;
  }

  h2 {
    margin: 0 auto 0 0;
    font-size: var(--sh-t26);
    font-weight: 600;
    letter-spacing: -0.05em;
  }

  span {
    color: var(--ui-text-dim, #9a9a9a);
    font-size: var(--sh-t13);
  }

  .stage {
    position: relative;
    flex: 1;
    min-height: 140px;
    overflow: hidden;
    border-radius: 16px;
    background: #111;
    cursor: grab;
    touch-action: pan-y;
  }

  iframe.canvas {
    position: fixed;
    top: 12px;
    right: 12px;
    bottom: 12px;
    z-index: 30;
    border-radius: 16px;
    background: #0b0b0b;
    transform: none !important;
  }

  iframe {
    position: absolute;
    top: 0;
    left: 0;
    width: 1280px;
    border: 0;
    pointer-events: none;
    transform-origin: 0 0;
  }

  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    user-select: none;
  }

  .label {
    margin: 0;
    text-align: center;
    font-size: var(--sh-t14);
  }

  .actions {
    display: flex;
    gap: 8px;
  }

  button {
    height: var(--sh-h44);
    border: 0;
    border-radius: 999px;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .x,
  .round {
    display: grid;
    width: var(--sh-h44);
    place-items: center;
    background: var(--sh-raised);
    color: var(--ui-text, #f5f5f5);
  }

  .x {
    width: var(--sh-h34);
    height: var(--sh-h34);
  }

  .yes {
    flex: 1;
    background: var(--sh-warm);
    color: #fff;
  }
</style>
