<script lang="ts">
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
  import { ARTIFACT_VIEWS, FRAME_ASPECT, FRAME_WIDTH_PX, Full, Inline, SOLO_MAX_HEIGHT_PX, SOLO_MAX_WIDTH_PX, dataUrl, excerptOf, lightboxOf, nameOf, previewOf, sizeOfPicture, soloWidth, stepped, textOf, titleOf, type ArtifactCard, type ViewerCard } from './artifact-view';
  import ChatViewer from './ChatViewer.svelte';
  import DownloadButton from './DownloadButton.svelte';
  import { artifactBytes } from './file-refs.svelte';
  import { addToBoard, boards } from './boards-state.svelte';
  import { openDocument, showSteps } from './view-actions.svelte';
  import { frameTitleOf } from './board-frame';
  import { BOARDABLE, boardItemOf } from './artifact-board';
  import type { Size } from '../picture-size';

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
  const solo = $derived(thumbs.length === 1);
  let loaded = $state<Record<string, Size>>({});
  const measure = (key: string, { naturalWidth: w, naturalHeight: h }: HTMLImageElement) => {
    if (w && h) {
      loaded[key] = { w, h };
    }
  };
  const sizeOf = (card: ArtifactCard): Size | null => loaded[card.key] ?? (card.bytes ? sizeOfPicture(card.bytes) : null);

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
  const viewerOf = (card: ArtifactCard): ViewerCard | null => (card.bytes ? { key: card.key, name: card.name, path: card.path, bytes: card.bytes, full: fullOf(card) } : null);
  const viewerCard = $derived(openCard ? viewerOf(openCard) : null);
  const lightboxCards = $derived(lightbox.flatMap((card) => viewerOf(card) ?? []));

  const step = (by: number) => (opened = lightbox[stepped(lightboxAt, by, lightbox.length)].key);

  const fileOf = (card: ArtifactCard) => ({ name: card.name, mimeType: card.bytes!.mimeType, data: card.bytes!.data });
  const scaled = (width: number) => (width ? width / FRAME_WIDTH_PX : 0);
</script>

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
    {#if card.bytes}<DownloadButton file={fileOf(card)} small />{/if}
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
    {#if card.bytes}<DownloadButton file={fileOf(card)} small />{/if}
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
      <div class="still has-download" data-testid="chat-still">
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
          {#if card.bytes && !blank}<DownloadButton file={fileOf(card)} small />{/if}
        </div>
      </div>
    {/each}
  </div>
{/if}

{#if thumbs.length}
  <div class="grid" class:column class:solo data-testid="chat-thumbs" style:--max-h="{SOLO_MAX_HEIGHT_PX}px" style:--max-w="{SOLO_MAX_WIDTH_PX}px">
    {#each thumbs as card (card.key)}
      {@const size = solo ? sizeOf(card) : null}
      <div class="thumb has-download" class:sized={size} style:--wide={size ? `${soloWidth(size)}px` : null} style:--ratio={size ? `${size.w} / ${size.h}` : null}>
        {#if card.bytes}
          <button type="button" class="open" aria-label="Enlarge {card.name}" data-testid="chat-thumb" onclick={() => (opened = card.key)}><img src={dataUrl(card.bytes)} alt={card.name} onload={(event) => measure(card.key, event.currentTarget as HTMLImageElement)} /></button>
        {:else}
          <span class="open pending" aria-hidden="true"></span>
        {/if}
        {@render head(card)}
      </div>
    {/each}
  </div>
{/if}

{#each others as card (card.key)}
  <div class="card has-download" class:doc={column} data-testid="chat-artifact" data-kind={card.kind}>
    {#if column}
      {@render paper(card)}
    {:else}
      {@render media(card)}
      {@render head(card)}
    {/if}
  </div>
{/each}

{#if viewerCard}
  <ChatViewer card={viewerCard} images={lightboxCards} index={lightboxAt} onstep={step} onclose={() => (opened = null)} onshow={onshow} />
{/if}

<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(108px, 1fr));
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
    object-fit: contain;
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
    position: relative;
    width: 100%;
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

  .grid.solo {
    grid-template-columns: minmax(0, 1fr);
    justify-items: start;
  }

  .solo .thumb {
    max-width: 100%;
  }

  .solo .thumb.sized {
    width: max(var(--wide), 160px);
  }

  .solo .open {
    width: fit-content;
    max-width: 100%;
    aspect-ratio: auto;
  }

  .solo .open img {
    display: block;
    width: auto;
    height: auto;
    max-width: min(100%, var(--max-w));
    max-height: var(--max-h);
  }

  .solo .sized .open {
    width: min(var(--wide), 100%);
    aspect-ratio: var(--ratio);
  }

  .solo .sized .open img {
    width: 100%;
    height: 100%;
  }

</style>
