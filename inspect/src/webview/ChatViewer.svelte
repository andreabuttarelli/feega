<script lang="ts">
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import X from '@lucide/svelte/icons/x';
  import { FileShow } from '../messages';
  import { dataUrl, Full, textOf, type ViewerCard } from './artifact-view';
  import { markdown } from './ai-markdown';
  import DownloadButton from './DownloadButton.svelte';

  type Props = {
    card: ViewerCard;
    images?: ViewerCard[];
    index?: number;
    testid?: string;
    backdropTestid?: string;
    backdropLabel?: string;
    onstep?: (by: number) => void;
    onclose: () => void;
    onshow?: (path: string, how: FileShow) => void;
  };

  let { card, images = [], index = 0, testid = 'chat-viewer', backdropTestid, backdropLabel = 'Close', onstep, onclose, onshow }: Props = $props();

  let dialog = $state<HTMLDialogElement>();

  const full = $derived(card.full);
  const stepping = $derived(full === Full.Lightbox && images.length > 1 && onstep !== undefined);

  $effect(() => {
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  });

  function cancel(event: Event) {
    event.preventDefault();
    onclose();
  }

  const step = (by: number) => stepping && onstep!(by);

  const KEYS: Record<string, () => void> = {
    Escape: () => onclose(),
    ArrowLeft: () => step(-1),
    ArrowRight: () => step(1)
  };

  function keys(event: KeyboardEvent) {
    const run = KEYS[event.key];
    if (!run) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    run();
  }
</script>

<svelte:window onkeydowncapture={keys} />

<dialog bind:this={dialog} class="viewer" data-testid={testid} aria-label={card.name} oncancel={cancel} onclose={onclose} onclick={(event) => event.target === event.currentTarget && onclose()}>
  <button type="button" class="shade" aria-label={backdropLabel} data-testid={backdropTestid} onclick={onclose}></button>
  <div class="top">
    <span class="title">{card.name}</span>
    {#if full === Full.Lightbox && images.length > 1}<span class="count" data-testid="chat-viewer-count">{index + 1} / {images.length}</span>{/if}
    {#if card.path}
      <button type="button" class="action" data-testid="chat-viewer-reveal" onclick={() => card.path && onshow?.(card.path, FileShow.Reveal)}>Reveal in Finder</button>
      <button type="button" class="action" data-testid="chat-viewer-open" onclick={() => card.path && onshow?.(card.path, FileShow.Open)}>Open</button>
    {/if}
    <DownloadButton file={{ name: card.name, mimeType: card.bytes.mimeType, data: card.bytes.data }} testid="chat-viewer-download" text always />
    <button type="button" class="action icon" aria-label="Close" onclick={onclose}><X size={14} /></button>
  </div>
  {#if full === Full.Lightbox}
    {#if stepping}
      <button type="button" class="step prev" aria-label="Previous image" data-testid="chat-viewer-prev" onclick={() => onstep?.(-1)}><ChevronLeft size={18} /></button>
      <button type="button" class="step next" aria-label="Next image" data-testid="chat-viewer-next" onclick={() => onstep?.(1)}><ChevronRight size={18} /></button>
    {/if}
    <div class="stage image-wrap"><img class="image" src={dataUrl(card.bytes)} alt={card.name} /></div>
  {:else if full === Full.Frame}
    <iframe class="stage page" title={card.name} sandbox="" srcdoc={textOf(card.bytes)}></iframe>
  {:else if full === Full.Reader}
    <div class="stage reader" data-testid="chat-reader">{@html markdown(textOf(card.bytes))}</div>
  {/if}
</dialog>

<style>
  .viewer {
    position: fixed;
    inset: 0;
    box-sizing: border-box;
    display: grid;
    grid-template: auto minmax(0, 1fr) / minmax(0, 1fr);
    width: 100vw;
    height: 100dvh;
    max-width: none;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--ui-text);
    overflow: hidden;
    -webkit-app-region: no-drag;
  }

  .viewer::backdrop {
    background: transparent;
  }

  .shade {
    all: unset;
    position: absolute;
    inset: 0;
    z-index: 0;
    width: 100%;
    height: 100%;
    background: rgb(0 0 0 / 0.92);
    -webkit-backdrop-filter: blur(24px);
    backdrop-filter: blur(24px);
    cursor: zoom-out;
  }

  .top {
    position: relative;
    z-index: 1;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 6px;
    justify-self: stretch;
    width: 100%;
    padding: 8px;
  }

  :global(html[data-platform='darwin']) .top {
    padding-left: 76px;
  }

  .title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .count {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .action {
    all: unset;
    display: inline-grid;
    place-items: center;
    padding: 4px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .action:hover {
    background: var(--ui-input-hover);
  }

  .action.icon {
    padding: 4px;
  }

  .stage {
    position: relative;
    z-index: 1;
    box-sizing: border-box;
    min-width: 0;
    min-height: 0;
    border-radius: var(--ui-radius-md);
  }

  .image-wrap {
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    place-items: center;
    width: 100%;
    height: 100%;
    --inset: clamp(20px, 7vw, 112px);
    box-sizing: border-box;
    padding: max(8px, calc(var(--inset) - 40px)) var(--inset) var(--inset);
    pointer-events: none;
  }

  .image {
    display: block;
    width: auto;
    height: auto;
    max-width: 100%;
    max-height: 100%;
    border-radius: var(--ui-radius-md);
    object-fit: contain;
    pointer-events: auto;
  }

  .page {
    width: calc(100% - 16px);
    height: calc(100% - 16px);
    margin: 8px;
    border: 0;
    background: white;
  }

  .reader {
    width: calc(100% - 16px);
    height: calc(100% - 16px);
    margin: 8px;
    padding: 14px 16px;
    overflow: auto;
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: 13px;
    line-height: 1.6;
  }

  .reader :global(pre) {
    overflow: auto;
    padding: 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .reader :global(table) {
    border-collapse: collapse;
  }

  .reader :global(th),
  .reader :global(td) {
    padding: 2px 8px;
    border: 1px solid var(--ui-divider);
  }

  .step {
    all: unset;
    position: absolute;
    top: 50%;
    z-index: 2;
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text);
    cursor: pointer;
  }

  .prev {
    left: 8px;
  }

  .next {
    right: 8px;
  }
</style>
