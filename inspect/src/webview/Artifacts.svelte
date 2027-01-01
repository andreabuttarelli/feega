<script lang="ts">
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import X from '@lucide/svelte/icons/x';
  import FileText from '@lucide/svelte/icons/file-text';
  import SquarePlus from '@lucide/svelte/icons/square-plus';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import Monitor from '@lucide/svelte/icons/monitor';
  import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
  import Frame from '@lucide/svelte/icons/frame';
  import { PreviewKind, changedSince, isBlankStill, labelOf, openStepOf, parsePreviewFile } from '../agents/preview';
  import { previews, refreshStill } from './preview-state.svelte';
  import { FileKind } from '../file-kind';
  import { FileShow } from '../messages';
  import type { ArtifactRef } from './ai-markdown';
  import { markdown } from './ai-markdown';
  import { ARTIFACT_VIEWS, FRAME_ASPECT, FRAME_WIDTH_PX, Full, Inline, dataUrl, excerptOf, lightboxOf, nameOf, previewOf, stepped, textOf, titleOf, type ArtifactCard } from './artifact-view';
  import { artifactBytes } from './file-refs.svelte';
  import { addToBoard, boards } from './boards-state.svelte';
  import { openDocument, showSteps } from './view-actions.svelte';
  import { frameTitleOf } from './board-frame';
  import { BOARDABLE, boardItemOf } from './artifact-board';

  type Picture = { key: string; name: string; mimeType: string; data: string };

  let { refs = [], pictures = [], column = false, latest = false, onshow }: { refs?: ArtifactRef[]; pictures?: Picture[]; column?: boolean; latest?: boolean; onshow: (path: string, how: FileShow) => void } = $props();

  const cards = $derived<ArtifactCard[]>([
    ...pictures.map(({ key, name, mimeType, data }) => ({ key, kind: FileKind.Image, name, path: null, bytes: { mimeType, data } })),
    ...refs.map(({ path, kind }) => ({ key: path, kind, name: (kind === FileKind.Html && frameTitleOf(boards.list, path)) || nameOf(path), path, bytes: artifactBytes(path) }))
  ]);
  const shown = $derived(cards.filter((card) => card.kind in ARTIFACT_VIEWS && card.bytes !== null));
  const stillOf = (card: ArtifactCard) => (card.path ? parsePreviewFile(card.path) : null);
  const stills = $derived(cards.filter((card) => card.kind === FileKind.Image && stillOf(card)).map((card) => ({ ...card, now: card.path ? (previews.fresh[card.path] ?? card.path) : '', bytes: artifactBytes(card.path ? (previews.fresh[card.path] ?? card.path) : '') ?? card.bytes })));
  const drawnAt = (path: string): number => parsePreviewFile(path)?.stamp ?? Number.MAX_SAFE_INTEGER;
  const idleRefresh = typeof requestIdleCallback === 'function' ? requestIdleCallback : (run: () => void) => setTimeout(run, 0);

  $effect(() => {
    if (!latest) {
      return;
    }
    const stale = stills.find((card) => card.path && changedSince(drawnAt(card.now), previews.changedAt));
    const spec = stale ? stillOf(stale) : null;
    if (!stale?.path || !spec) {
      return;
    }
    const from = stale.path;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const attempt = () => {
      const wait = refreshStill(from, spec);
      retry = wait > 0 ? setTimeout(() => idleRefresh(attempt), wait) : undefined;
    };
    idleRefresh(attempt);

    return () => clearTimeout(retry);
  });
  const thumbs = $derived(shown.filter((card) => ARTIFACT_VIEWS[card.kind]?.inline === Inline.Thumb && !stillOf(card)));
  const STILL_ICONS = { [PreviewKind.Page]: Smartphone, [PreviewKind.Canvas]: Monitor, [PreviewKind.Board]: LayoutDashboard, [PreviewKind.Frame]: Frame };
  const others = $derived(shown.filter((card) => ARTIFACT_VIEWS[card.kind]?.inline !== Inline.Thumb));

  let opened = $state<string | null>(null);
  let frameWidth = $state(0);
  let choosing = $state<string | null>(null);

  function put(card: ArtifactCard, boardId: string | null) {
    const fresh = boardItemOf(card);
    choosing = null;
    if (fresh) {
      void addToBoard(boardId, fresh);
    }
  }

  const read = (card: ArtifactCard) => {
    if (!card.path || !openDocument(card.path)) {
      opened = card.key;
    }
  };

  const openCard = $derived(cards.find((card) => card.key === opened) ?? null);
  const lightbox = $derived(lightboxOf(cards));
  const lightboxAt = $derived(lightbox.findIndex((card) => card.key === opened));
  const fullOf = (card: ArtifactCard) => ARTIFACT_VIEWS[card.kind]?.full ?? Full.Nothing;

  const step = (by: number) => (opened = lightbox[stepped(lightboxAt, by, lightbox.length)].key);

  function keys(event: KeyboardEvent) {
    if (!opened) {
      return;
    }
    if (event.key === 'Escape') {
      opened = null;
    } else if (event.key === 'ArrowLeft' && lightboxAt >= 0) {
      step(-1);
    } else if (event.key === 'ArrowRight' && lightboxAt >= 0) {
      step(1);
    }
  }

  const scaled = (width: number) => (width ? width / FRAME_WIDTH_PX : 0);
</script>

<svelte:window onkeydown={keys} />

{#snippet reveal(card: ArtifactCard)}
  <button type="button" class="name" title={card.path ?? card.name} disabled={!card.path} onclick={() => card.path && onshow(card.path, FileShow.Reveal)}>{card.name}</button>
{/snippet}

{#snippet board(card: ArtifactCard)}
  {#if BOARDABLE.has(card.kind)}
    <span class="boardwrap">
      <button type="button" class={column ? 'board-icon' : 'board'} aria-label={column ? 'Add to board' : undefined} title={column ? 'Add to board' : undefined} onclick={() => (choosing = choosing === card.key ? null : card.key)} data-testid="artifact-board" data-open={choosing === card.key || undefined}>{#if column}<SquarePlus size={15} />{:else}Add to board{/if}</button>
      {#if choosing === card.key}
        <span class="boards" role="menu" data-testid="artifact-board-menu">
          {#each boards.list as one (one.id)}
            <button type="button" role="menuitem" onclick={() => put(card, one.id)}>{one.title}</button>
          {/each}
          <button type="button" role="menuitem" onclick={() => put(card, null)}>New board</button>
        </span>
      {/if}
    </span>
  {:else if !column}
    <button type="button" class="board" disabled title="Only images and notes go on a board" data-testid="artifact-board">Add to board</button>
  {/if}
{/snippet}

{#snippet head(card: ArtifactCard)}
  <div class="head">
    {@render reveal(card)}
    {@render board(card)}
  </div>
{/snippet}

{#snippet media(card: ArtifactCard)}
  {@const inline = ARTIFACT_VIEWS[card.kind]?.inline}
  {#if !card.bytes}
    <span class="body pending" aria-hidden="true"></span>
  {:else if inline === Inline.Player}
    <video class="body video" src={dataUrl(card.bytes)} controls playsinline preload="metadata" aria-label={card.name}><track kind="captions" /></video>
  {:else if inline === Inline.Frame}
    <div class="body frame" style:aspect-ratio={FRAME_ASPECT} bind:clientWidth={frameWidth}>
      <iframe title={card.name} sandbox="" srcdoc={textOf(card.bytes)} style:width="{FRAME_WIDTH_PX}px" style:transform="scale({scaled(frameWidth)})"></iframe>
      <button type="button" class="cover" aria-label="Open {card.name}" data-testid="chat-artifact-open" onclick={() => (opened = card.key)}></button>
    </div>
  {:else if inline === Inline.Reader}
    {@const text = textOf(card.bytes)}
    <button type="button" class="body note" aria-label="Open {card.name}" data-testid="chat-artifact-open" onclick={() => read(card)}>
      <strong>{titleOf(text, card.name)}</strong>
      <span>{previewOf(text)}</span>
    </button>
  {/if}
{/snippet}

{#snippet paper(card: ArtifactCard)}
  {@const text = card.bytes && ARTIFACT_VIEWS[card.kind]?.inline === Inline.Reader ? textOf(card.bytes) : null}
  {@const title = text === null ? card.name : titleOf(text, card.name)}
  {@const excerpt = text === null ? '' : excerptOf(text)}
  <div class="doc-head">
    <FileText size={16} />
    <div class="doc-names">
      {#if text === null}
        {@render reveal(card)}
      {:else}
        <span class="doc-title" title={title}>{title}</span>
        {#if !text.trim()}
          <span class="doc-file" title={card.path}>{title === card.name ? 'Empty document' : card.name}</span>
        {:else if title !== card.name}
          <span class="doc-file" title={card.path}>{card.name}</span>
        {/if}
      {/if}
    </div>
    {@render board(card)}
  </div>
  {#if text === null}
    {@render media(card)}
  {:else}
    {#if excerpt}<div class="excerpt" inert>{@html markdown(excerpt)}</div>{/if}
    <button type="button" class="cover" aria-label="Open {title}" data-testid="chat-artifact-open" onclick={() => read(card)}></button>
  {/if}
{/snippet}

{#if stills.length}
  <div class="stills" class:column data-testid="chat-stills">
    {#each stills as card (card.key)}
      {@const spec = stillOf(card)!}
      {@const Icon = STILL_ICONS[spec.kind]}
      {@const blank = card.bytes ? isBlankStill(card.bytes.data) : false}
      <div class="still" data-testid="chat-still">
        {#if card.bytes && !blank}
          <div class="frame-pic">
            <button type="button" class="pic" aria-label="Enlarge {labelOf(spec)}" data-testid="chat-thumb" onclick={() => (opened = card.key)}><img src={dataUrl(card.bytes)} alt={labelOf(spec)} /></button>
            <button type="button" class="open-pill" data-testid="chat-still-open" onclick={() => void showSteps([openStepOf(spec)])}>Open</button>
          </div>
        {:else if card.bytes === null || blank}
          <span class="pic gone" data-testid="chat-still-gone">{blank ? 'Could not draw this' : 'No longer here'}</span>
        {:else}
          <span class="pic gone" data-testid="chat-still-drawing">Drawing...</span>
        {/if}
        <div class="label">
          <Icon size={12} />
          <span class="name" title={labelOf(spec)}>{labelOf(spec)}</span>
          {#if card.bytes && !blank && changedSince(drawnAt(card.now), previews.changedAt)}<span class="since" data-testid="chat-still-changed">changed since</span>{/if}
        </div>
      </div>
    {/each}
  </div>
{/if}

{#if thumbs.length}
  <div class="grid" class:column data-testid="chat-thumbs">
    {#each thumbs as card (card.key)}
      <div class="thumb">
        {#if card.bytes}
          <button type="button" class="open" aria-label="Enlarge {card.name}" data-testid="chat-thumb" onclick={() => (opened = card.key)}><img src={dataUrl(card.bytes)} alt={card.name} /></button>
        {:else}
          <span class="open pending" aria-hidden="true"></span>
        {/if}
        {@render head(card)}
      </div>
    {/each}
  </div>
{/if}

{#each others as card (card.key)}
  <div class="card" class:doc={column} data-testid="chat-artifact" data-kind={card.kind}>
    {#if column}
      {@render paper(card)}
    {:else}
      {@render media(card)}
      {@render head(card)}
    {/if}
  </div>
{/each}

{#if openCard?.bytes}
  <div class="overlay" role="dialog" aria-modal="true" aria-label={openCard.name} data-testid="chat-viewer">
    <button type="button" class="backdrop" aria-label="Close" onclick={() => (opened = null)}></button>
    <div class="top">
      <span class="title">{openCard.name}</span>
      {#if fullOf(openCard) === Full.Lightbox && lightbox.length > 1}<span class="count" data-testid="chat-viewer-count">{lightboxAt + 1} / {lightbox.length}</span>{/if}
      {#if openCard.path}
        <button type="button" class="action" data-testid="chat-viewer-reveal" onclick={() => openCard.path && onshow(openCard.path, FileShow.Reveal)}>Reveal in Finder</button>
        <button type="button" class="action" data-testid="chat-viewer-open" onclick={() => openCard.path && onshow(openCard.path, FileShow.Open)}>Open</button>
      {/if}
      <button type="button" class="action icon" aria-label="Close" onclick={() => (opened = null)}><X size={14} /></button>
    </div>
    {#if fullOf(openCard) === Full.Lightbox}
      {#if lightbox.length > 1}
        <button type="button" class="step prev" aria-label="Previous image" data-testid="chat-viewer-prev" onclick={() => step(-1)}><ChevronLeft size={18} /></button>
        <button type="button" class="step next" aria-label="Next image" data-testid="chat-viewer-next" onclick={() => step(1)}><ChevronRight size={18} /></button>
      {/if}
      <img class="stage" src={dataUrl(openCard.bytes)} alt={openCard.name} />
    {:else if fullOf(openCard) === Full.Frame}
      <iframe class="stage page" title={openCard.name} sandbox="" srcdoc={textOf(openCard.bytes)}></iframe>
    {:else if fullOf(openCard) === Full.Reader}
      <div class="stage reader" data-testid="chat-reader">{@html markdown(textOf(openCard.bytes))}</div>
    {/if}
  </div>
{/if}

<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
    gap: 6px;
    margin-top: 6px;
  }

  .thumb,
  .card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    margin-top: 6px;
  }

  .card:has(.frame) {
    max-width: 220px;
  }

  .grid .thumb {
    margin-top: 0;
  }

  .stills {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 8px;
    margin-top: 6px;
    --still-h: 168px;
  }

  .stills.column {
    --still-h: 132px;
  }

  .still {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    max-width: 100%;
    color: var(--ui-text-3);
  }

  .frame-pic {
    position: relative;
    display: flex;
    max-width: 100%;
  }

  .pic {
    all: unset;
    display: flex;
    max-width: 100%;
    overflow: hidden;
    border: 1px solid var(--ui-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    cursor: zoom-in;
  }

  .pic img {
    display: block;
    height: var(--still-h);
    width: auto;
    max-width: 100%;
    object-fit: contain;
  }

  .gone {
    display: grid;
    place-items: center;
    height: var(--still-h);
    width: var(--still-h);
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    cursor: default;
  }

  .open-pill {
    all: unset;
    position: absolute;
    top: 6px;
    right: 6px;
    padding: 2px 8px;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-bg);
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
    cursor: pointer;
    opacity: 0;
  }

  .frame-pic:hover .open-pill,
  .open-pill:focus-visible {
    opacity: 1;
  }

  @media (hover: none) {
    .open-pill {
      opacity: 1;
    }
  }

  .label {
    display: flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
    font-size: var(--ui-text-xs);
  }

  .since {
    flex: none;
    color: var(--ui-text-3);
    font-style: italic;
  }

  .open {
    all: unset;
    display: block;
    aspect-ratio: 4 / 3;
    overflow: hidden;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    cursor: zoom-in;
  }

  .open:focus-visible {
    outline: 1px solid var(--ui-accent);
  }

  .open img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .pending {
    display: block;
    min-height: 60px;
    background: var(--ui-input);
  }

  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .name {
    all: unset;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .name:disabled {
    cursor: default;
  }

  .board {
    all: unset;
    flex: none;
    padding: 0 6px;
    border-radius: var(--ui-radius-xs);
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .board:hover:not(:disabled) {
    color: var(--ui-text-1);
    background: var(--ui-bg-hover);
  }

  .board:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .boardwrap {
    position: relative;
    flex: none;
  }

  .boards {
    position: absolute;
    right: 0;
    bottom: 100%;
    z-index: 5;
    display: flex;
    flex-direction: column;
    min-width: 140px;
    padding: 4px;
    border: 1px solid var(--ui-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-bg-2);
  }

  .boards button {
    all: unset;
    padding: 4px 8px;
    border-radius: var(--ui-radius-xs);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    white-space: nowrap;
    cursor: pointer;
  }

  .boards button:hover {
    background: var(--ui-bg-hover);
    color: var(--ui-text-1);
  }

  .board-icon {
    all: unset;
    display: grid;
    flex: none;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: var(--ui-radius-sm);
    color: var(--ui-text-3);
    cursor: pointer;
    opacity: 0;
  }

  .board-icon:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .board-icon:focus-visible {
    outline: 1px solid var(--ui-accent);
  }

  .card:hover .board-icon,
  .card:focus-within .board-icon,
  .thumb:hover .board-icon,
  .thumb:focus-within .board-icon,
  .board-icon[data-open] {
    opacity: 1;
  }

  @media (hover: none) {
    .board-icon {
      opacity: 1;
    }
  }

  .doc {
    position: relative;
    box-sizing: border-box;
    width: 100%;
    max-width: var(--chat-box);
    gap: 8px;
    padding: 10px 12px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-lg);
    background: var(--ui-input);
  }

  .doc:has(> .cover:hover) {
    background: var(--ui-input-hover);
  }

  .doc > .cover {
    border-radius: inherit;
    cursor: pointer;
  }

  .doc > .cover:focus-visible {
    outline: 1px solid var(--ui-accent);
  }

  .doc-head {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    color: var(--ui-text-3);
  }

  .doc-head > :global(svg) {
    flex: none;
  }

  .doc-head .boardwrap {
    z-index: 1;
  }

  .doc-names {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    line-height: 1.4;
  }

  .doc-title,
  .doc-file {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .doc-title,
  .doc-names .name {
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  .doc-names .name {
    flex: none;
  }

  .doc-file {
    font-size: var(--ui-text-xs);
  }

  .excerpt {
    max-height: 72px;
    overflow: hidden;
    overflow-wrap: anywhere;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    line-height: 1.5;
    mask-image: linear-gradient(#000 44px, transparent 72px);
  }

  .excerpt :global(:is(p, ul, ol, blockquote, pre, h3, h4, h5, h6, hr, .table-wrap)) {
    margin: 0 0 6px;
  }

  .excerpt :global(:is(h3, h4, h5, h6)) {
    color: var(--ui-text);
    font-size: inherit;
  }

  .excerpt :global(:is(ul, ol)) {
    padding-left: 18px;
  }

  .excerpt :global(blockquote) {
    padding-left: 8px;
    border-left: 2px solid var(--ui-field-border);
  }

  .excerpt :global(table) {
    border-collapse: collapse;
  }

  .excerpt :global(:is(th, td)) {
    padding: 1px 6px;
    border: 1px solid var(--ui-field-border);
    text-align: left;
  }

  .excerpt :global(hr) {
    border: 0;
    border-top: 1px solid var(--ui-field-border);
  }

  .excerpt :global(:is(img, video)) {
    max-width: 100%;
  }

  .excerpt :global(:is(.copy, .lang, .fold)) {
    display: none;
  }

  .body {
    display: block;
    width: 100%;
    overflow: hidden;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
  }

  .video {
    max-height: 260px;
  }

  .frame {
    position: relative;
  }

  .frame iframe {
    position: absolute;
    top: 0;
    left: 0;
    height: calc(1280px * 10 / 16);
    border: 0;
    background: white;
    transform-origin: 0 0;
    pointer-events: none;
  }

  .cover {
    all: unset;
    position: absolute;
    inset: 0;
    cursor: zoom-in;
  }

  .note {
    all: unset;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 100%;
    max-height: 132px;
    padding: 10px 12px;
    overflow: hidden;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    line-height: 1.5;
    white-space: pre-line;
    cursor: pointer;
  }

  .note strong {
    color: var(--ui-text);
  }

  .excerpt :global(a) {
    color: inherit;
  }

  .grid.column .name {
    line-height: 24px;
  }

  .doc .boards,
  .grid.column .boards {
    border-color: var(--ui-field-border);
    background: var(--ui-menu);
  }

  .doc .boards button:hover,
  .grid.column .boards button:hover {
    background: var(--ui-input-hover);
  }

  .doc .boards {
    top: 100%;
    bottom: auto;
  }

  .doc .frame,
  .doc .video {
    max-height: 180px;
  }

  .grid.column {
    grid-template-columns: repeat(auto-fill, 96px);
    width: 100%;
    max-width: var(--chat-box);
  }

  .grid.column {
    position: relative;
  }

  .grid.column .boardwrap {
    position: static;
  }

  .grid.column .boards {
    right: auto;
    bottom: auto;
    left: 0;
    width: max-content;
    max-width: 100%;
  }

  .grid.column .boards button {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .overlay {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: grid;
    grid-template-rows: auto 1fr;
    place-items: center;
    padding: 8px;
  }

  .backdrop {
    all: unset;
    position: absolute;
    inset: 0;
    background: color-mix(in srgb, var(--ui-bg) 88%, transparent);
    cursor: zoom-out;
  }

  .top {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 6px;
    justify-self: stretch;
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

  .stage {
    position: relative;
    z-index: 1;
    max-width: 100%;
    max-height: 100%;
    border-radius: var(--ui-radius-md);
  }

  .page {
    width: 100%;
    height: 100%;
    border: 0;
    background: white;
  }

  .reader {
    box-sizing: border-box;
    width: 100%;
    height: 100%;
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
