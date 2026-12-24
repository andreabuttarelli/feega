<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ColumnWidth, clampChat } from './chat-layout';
  import { Piece, Zone, type ShellPlan } from './shell-plan';

  type Props = {
    plan: ShellPlan;
    pieces: Partial<Record<Piece, Snippet>>;
    width: ColumnWidth;
    dragged: number | null;
    page: Snippet;
    pageHidden: boolean;
    thumbing: boolean;
    split: boolean;
    tabs: Snippet;
    pill: Snippet;
    dialogs: Snippet;
  };

  let { plan, pieces, width, dragged = $bindable(), page, pageHidden, thumbing, split, tabs, pill, dialogs }: Props = $props();

  let shell = $state<HTMLElement | null>(null);
  let dragging = $state(false);

  const columnPx = $derived(width === ColumnWidth.Wanted ? (dragged ?? plan.widths[width]) : plan.widths[width]);

  function grab(event: PointerEvent) {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    dragging = true;
  }

  function drag(event: PointerEvent) {
    if (!dragging || !shell) {
      return;
    }
    dragged = clampChat(event.clientX - shell.getBoundingClientRect().left);
  }
</script>

{#snippet zone(id: Zone)}
  {#each plan.zones[id] as piece (piece)}{@render pieces[piece]?.()}{/each}
{/snippet}

{@render zone(Zone.Rail)}
<main class="chat-shell" class:dragging bind:this={shell} style:--cl-chat="{columnPx}px" data-testid="chat-shell">
  {@render zone(Zone.Column)}
  <div class="chat-divider" role="separator" aria-orientation="vertical" aria-label="Resize chat" data-testid="chat-divider" onpointerdown={grab} onpointermove={drag} onpointerup={() => (dragging = false)} onpointercancel={() => (dragging = false)}></div>
  {@render tabs()}
  <section class="chat-stage" class:split data-testid="chat-stage">
    <div class="chat-page" class:hidden={pageHidden} class:thumbing>{@render page()}</div>
    {@render zone(Zone.Stage)}
    {@render pill()}
  </section>
  {@render dialogs()}
</main>

<style>
  .chat-shell {
    --float-gap: 16px;
    --top-row: 0px;
    --canvas-top: 0px;
    --strip-height: 36px;
    position: relative;
    display: grid;
    flex: 1 1 0;
    grid-template-columns: var(--cl-chat) minmax(0, 1fr);
    grid-template-rows: calc(var(--sh-h52) + 8px) minmax(0, 1fr);
    min-width: 0;
    height: 100%;
    overflow: hidden;
  }

  .chat-divider {
    z-index: 6;
    grid-column: 2;
    grid-row: 1 / -1;
    width: 14px;
    margin-left: -9px;
    border-radius: 7px;
    cursor: col-resize;
    touch-action: none;
  }

  .chat-divider:hover,
  .dragging > .chat-divider {
    background: color-mix(in srgb, var(--ui-accent) 35%, transparent);
  }

  .chat-stage {
    position: relative;
    grid-column: 2;
    grid-row: 2;
    min-width: 0;
    min-height: 0;
    margin: 0 12px 12px;
    overflow: hidden;
    border-radius: 22px;
    background: var(--cl-stage);
  }

  .chat-stage.split {
    --pill-x: 25%;
  }

  .chat-page {
    position: absolute;
    inset: 0;
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  }

  .chat-page.hidden {
    display: none;
  }

  .chat-page.hidden.thumbing {
    display: grid;
    position: fixed;
    inset: 0 auto auto -10000px;
    width: 640px;
    height: 480px;
  }

  .dragging {
    cursor: col-resize;
  }

  .dragging .chat-page {
    pointer-events: none;
  }
</style>
