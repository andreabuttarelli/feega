<script lang="ts">
  import { onMount } from 'svelte';
  import X from '@lucide/svelte/icons/x';
  import { toHost } from './host';
  import { fullShotOf } from './canvas-shot';
  import { Ask } from './compare-ask';
  import { diffPixels, type Raster } from './pixel-diff';
  import { previewOf, trees } from './worktree-panel.svelte';
  import { BranchOutcome, LOCATION, MergeMode, PreviewState, SCROLL_AT, SCROLL_SYNC, SCROLL_TO, ToHost } from '../messages';

  let { route, onclose }: { route: string; onclose: () => void } = $props();

  const SHOT_SCALE = 1;
  const SHOT_MAX_HEIGHT = 6000;
  const SETTLE_MS = 400;

  const target = $derived(trees.compare!);
  const basePreview = $derived(previewOf(target.base.path));
  const treePreview = $derived(previewOf(target.tree.path));
  const review = $derived(trees.review && trees.review.path === target.tree.path ? trees.review : null);

  let shared = $state(trees.compare?.route ?? route);
  let diffing = $state(false);
  let measuring = $state(false);
  let measured = $state<{ share: number; changed: number } | null>(null);
  let diffError = $state('');
  let ask = $state<Ask>(Ask.None);
  let root: HTMLElement | undefined = $state();
  let overlay: HTMLCanvasElement | undefined = $state();

  const urlOf = (base: string | null | undefined) => (base ? `${base.replace(/\/$/, '')}${shared}` : '');

  const originOf = (frame: HTMLIFrameElement | undefined) => (frame?.src ? new URL(frame.src).origin : null);

  const frameOf = (side: string) => root?.querySelector<HTMLIFrameElement>(`[data-side=${side}] iframe`) ?? undefined;

  const other = (frame: Window | null): HTMLIFrameElement | undefined => (frame === frameOf('base')?.contentWindow ? frameOf('tree') : frame === frameOf('tree')?.contentWindow ? frameOf('base') : undefined);

  function follow(frame: HTMLIFrameElement | undefined) {
    const origin = originOf(frame);
    origin && frame?.contentWindow?.postMessage({ type: SCROLL_SYNC }, origin);
  }

  const PLACE_AFTER_MS = [0, 400, 1200];

  function place(frame: HTMLIFrameElement | undefined) {
    const origin = originOf(frame);
    const y = target.scrollY;
    if (!origin || !y) {
      return;
    }

    PLACE_AFTER_MS.forEach((wait) => setTimeout(() => frame?.contentWindow?.postMessage({ type: SCROLL_TO, y }, origin), wait));
  }

  function loaded(frame: HTMLIFrameElement | undefined) {
    follow(frame);
    place(frame);
  }

  function heard(event: MessageEvent) {
    const twin = other(event.source as Window | null);
    if (!twin || !event.data) {
      return;
    }

    const origin = originOf(twin);
    if (event.data.type === LOCATION && event.data.path !== shared) {
      shared = event.data.path;
    }
    if (event.data.type === SCROLL_AT && origin) {
      twin.contentWindow?.postMessage({ type: SCROLL_TO, ratio: event.data.ratio }, origin);
    }
  }

  onMount(() => {
    toHost({ kind: ToHost.TreeCompare, paths: [target.base.path!, target.tree.path!] });
    toHost({ kind: ToHost.TreeReview, base: target.base.branch, path: target.tree.path! });
    window.addEventListener('message', heard);

    return () => window.removeEventListener('message', heard);
  });

  async function rasterOf(frame: HTMLIFrameElement): Promise<Raster | null> {
    const shot = await fullShotOf(frame, { scale: SHOT_SCALE, maxHeight: SHOT_MAX_HEIGHT });
    if (!('snap' in shot)) {
      diffError = shot.reason;

      return null;
    }

    const image = new Image();
    image.src = shot.snap.url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);

    return { width: canvas.width, height: canvas.height, data: context.getImageData(0, 0, canvas.width, canvas.height).data };
  }

  async function toggleDiff() {
    if (diffing) {
      diffing = false;

      return;
    }
    const [left, right] = [frameOf('base'), frameOf('tree')];
    if (!left || !right || measuring) {
      return;
    }

    measuring = true;
    diffError = '';
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    const [before, after] = [await rasterOf(left), await rasterOf(right)];
    measuring = false;
    if (!before || !after) {
      return;
    }

    const found = diffPixels(before, after);
    measured = { share: found.share, changed: found.changed };
    diffing = true;
    await Promise.resolve();
    if (overlay) {
      overlay.width = found.overlay.width;
      overlay.height = found.overlay.height;
      overlay.getContext('2d')!.putImageData(new ImageData(found.overlay.data, found.overlay.width, found.overlay.height), 0, 0);
    }
  }

  const merge = (mode: MergeMode) => (toHost({ kind: ToHost.TreeMerge, base: target.base.branch, path: target.tree.path!, mode }), (ask = Ask.None));

  const discard = (force: boolean) => (toHost({ kind: ToHost.TreeDiscard, path: target.tree.path!, force }), (ask = Ask.None));

  $effect(() => {
    if (trees.note?.path !== target.tree.path) {
      return;
    }
    if (trees.note.outcome === BranchOutcome.Failed && trees.note.text.includes('Discard anyway')) {
      ask = Ask.DiscardUnmerged;
    }
  });

  const gone = $derived(!trees.view?.trees.some((each) => each.path === target.tree.path));

  $effect(() => {
    if (gone && trees.view) {
      onclose();
    }
  });

  const pending = (state: PreviewState | undefined) => state !== PreviewState.Ready;
  const percent = (share: number) => `${(share * 100).toFixed(1)}%`;
</script>

<section class="compare" bind:this={root} data-testid="compare" aria-label="Compare worktrees">
  <header>
    <span class="title">Compare</span>
    <label class="route">Route <input type="text" bind:value={shared} aria-label="Route" data-testid="compare-route" /></label>
    <button type="button" class="chip" class:on={diffing} disabled={measuring} data-testid="compare-diff" onclick={toggleDiff}>{measuring ? 'Measuring…' : diffing ? 'Hide pixel diff' : 'Pixel diff'}</button>
    {#if measured && diffing}<span class="stat" data-testid="compare-stat">{percent(measured.share)} of pixels changed</span>{/if}
    {#if diffError}<span class="stat err">{diffError}</span>{/if}
    <span class="grow"></span>
    <button type="button" class="icon" aria-label="Close compare" data-testid="compare-close" onclick={onclose}><X size={14} /></button>
  </header>
  <div class="body">
    <div class="panes" class:hidden={diffing}>
      {#each [{ side: 'base', row: target.base, preview: basePreview }, { side: 'tree', row: target.tree, preview: treePreview }] as pane (pane.side)}
        <div class="pane" data-testid="compare-pane" data-side={pane.side}>
          <div class="label" data-testid="compare-label">{pane.row.branch}<span>{pane.side === 'base' ? 'base' : 'worktree'}</span></div>
          {#if pending(pane.preview?.state)}
            <div class="wait" data-testid="compare-wait">{pane.preview?.state === PreviewState.Failed ? `Preview failed: ${pane.preview.reason}` : 'Starting preview…'}</div>
          {:else}
            <iframe
              title={pane.row.branch}
              src={urlOf(pane.preview?.url)}
              onload={() => loaded(frameOf(pane.side))}
              data-testid="compare-frame"
            ></iframe>
          {/if}
        </div>
      {/each}
    </div>
    <div class="overlay" class:hidden={!diffing} data-testid="compare-overlay"><canvas bind:this={overlay}></canvas></div>
    <aside class="review" data-testid="compare-review">
      <h3>Files changed</h3>
      {#if review}
        <p class="meta">{review.ahead} ahead, {review.behind} behind {review.base}</p>
        <ul data-testid="compare-files">
          {#each review.files as file (file.path)}
            <li><span class="path">{file.path}</span><span class="add">{file.added === null ? 'bin' : `+${file.added}`}</span><span class="del">{file.removed === null ? '' : `-${file.removed}`}</span></li>
          {:else}
            <li class="none">No changes against {review.base}</li>
          {/each}
        </ul>
      {:else}
        <p class="meta">Reading changes…</p>
      {/if}
      {#if trees.note && trees.note.path === target.tree.path}<p class="note" data-testid="compare-note" class:err={trees.note.outcome !== BranchOutcome.Done}>{trees.note.text}</p>{/if}
      <div class="actions">
        <button type="button" class="primary" data-testid="compare-merge" disabled={!review || review.ahead === 0} onclick={() => (ask = Ask.Merge)}>Merge into {target.base.branch}</button>
        <button type="button" class="danger" data-testid="compare-discard" onclick={() => (ask = Ask.Discard)}>Discard worktree</button>
      </div>
    </aside>
  </div>
  {#if ask !== Ask.None}
    <div class="confirm" role="dialog" aria-modal="true" data-testid="compare-confirm">
      <div class="card">
        {#if ask === Ask.Merge}
          <h4>Merge {target.tree.branch} into {target.base.branch}?</h4>
          <p>{review?.files.length ?? 0} {review?.files.length === 1 ? "file changes" : "files change"} in {target.base.branch}. {review && !review.canFastForward ? `${target.base.branch} moved on, so only a merge commit works.` : 'A fast-forward keeps history linear.'}</p>
          <div class="buttons">
            <button type="button" onclick={() => (ask = Ask.None)}>Cancel</button>
            <button type="button" disabled={!review?.canFastForward} data-testid="confirm-ff" onclick={() => merge(MergeMode.FastForward)}>Fast-forward</button>
            <button type="button" class="primary" data-testid="confirm-merge" onclick={() => merge(MergeMode.Commit)}>Merge commit</button>
          </div>
        {:else if ask === Ask.Discard}
          <h4>Discard {target.tree.branch}?</h4>
          <p>Removes the worktree folder and deletes the branch. A branch with unmerged commits is kept unless you confirm again.</p>
          <div class="buttons">
            <button type="button" onclick={() => (ask = Ask.None)}>Cancel</button>
            <button type="button" class="danger" data-testid="confirm-discard" onclick={() => discard(false)}>Discard</button>
          </div>
        {:else}
          <h4>{target.tree.branch} has unmerged work</h4>
          <p>Discarding deletes those commits for good.</p>
          <div class="buttons">
            <button type="button" onclick={() => (ask = Ask.None)}>Keep it</button>
            <button type="button" class="danger" data-testid="confirm-discard-force" onclick={() => discard(true)}>Discard anyway</button>
          </div>
        {/if}
      </div>
    </div>
  {/if}
</section>

<style>
  .compare {
    position: fixed;
    z-index: 25;
    inset: 0 0 0 var(--rail-w, 44px);
    display: flex;
    flex-direction: column;
    background: var(--ui-panel);
    color: var(--ui-text);
  }

  header {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 40px;
    padding: 0 12px;
    border-bottom: 1px solid var(--ui-divider);
    font-size: var(--ui-text-sm);
  }

  .title {
    font-weight: 600;
  }

  .grow {
    flex: 1;
  }

  .route {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .route input {
    width: 160px;
    height: 24px;
    padding: 0 8px;
    border: 1px solid var(--ui-line-strong);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-family: ui-monospace, Menlo, monospace;
  }

  .chip {
    height: 24px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .chip.on {
    background: var(--ui-accent);
    color: var(--ui-accent-text, #fff);
  }

  .stat {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .stat.err {
    color: var(--ui-danger, #d33);
  }

  .icon {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .body {
    display: flex;
    flex: 1;
    min-height: 0;
  }

  .panes {
    display: flex;
    flex: 1;
    min-width: 0;
  }

  .hidden {
    display: none;
  }

  .pane {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    border-right: 1px solid var(--ui-divider);
  }

  .label {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 28px;
    padding: 0 12px;
    font-family: ui-monospace, Menlo, monospace;
    font-size: var(--ui-text-xs);
  }

  .label span {
    color: var(--ui-text-3);
    font-family: inherit;
  }

  iframe {
    flex: 1;
    width: 100%;
    border: 0;
    background: #fff;
  }

  .wait {
    display: grid;
    flex: 1;
    place-items: center;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .overlay {
    flex: 1;
    min-width: 0;
    overflow: auto;
    background: #fff;
  }

  .overlay canvas {
    display: block;
    width: 100%;
  }

  .review {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 6px;
    width: 260px;
    padding: 10px 12px;
    overflow: auto;
    font-size: var(--ui-text-xs);
  }

  .review h3 {
    margin: 0;
    font-size: var(--ui-text-sm);
  }

  .meta,
  .note {
    margin: 0;
    color: var(--ui-text-2);
  }

  .note.err {
    color: var(--ui-danger, #d33);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    gap: 6px;
    font-family: ui-monospace, Menlo, monospace;
  }

  li.none {
    color: var(--ui-text-3);
  }

  .path {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .add {
    color: var(--ui-success, #2a9d4a);
  }

  .del {
    color: var(--ui-danger, #d33);
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: auto;
  }

  button.primary,
  button.danger,
  .buttons button {
    height: 28px;
    padding: 0 12px;
    border: 1px solid var(--ui-line-strong);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  button.primary {
    border-color: transparent;
    background: var(--ui-accent);
    color: var(--ui-accent-text, #fff);
  }

  button.danger {
    color: var(--ui-danger, #d33);
  }

  button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .confirm {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: rgb(0 0 0 / 0.45);
  }

  .card {
    width: 360px;
    padding: 16px;
    border: 1px solid var(--ui-line-strong);
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-panel);
  }

  .card h4 {
    margin: 0 0 6px;
    font-size: var(--ui-text-sm);
  }

  .card p {
    margin: 0 0 12px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
  }
</style>
