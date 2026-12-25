<script lang="ts">
  import { canvasFrame } from '../page-effects';
  import { onMount } from 'svelte';
  import { DropdownMenu } from 'bits-ui';
  import X from '@lucide/svelte/icons/x';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
  import { toHost } from './host';
  import { fullShotOf } from './canvas-shot';
  import { Ask } from './compare-ask';
  import type { Raster } from './pixel-diff';
  import { diffOffThread } from './pixel-diff-thread';
  import { previewOf, trees } from './worktree-panel.svelte';
  import { componentUrlOf, inScope, missingOn } from './compare-component';
  import { statusOf } from './canvas-card';
  import { EMPTY_ENV, type PropEnv } from './prop-env';
  import type { PropControl, PropValue } from './prop-controls';
  import { shownControls } from './prop-widgets';
  import PropRow from './PropRow.svelte';
  import { Side, SideKind, choicesOf, discardable, kindOf, mergeOf, reviewOf, swapped } from './compare-sides';
  import { BranchOutcome, LOCATION, MergeMode, PreviewState, SCROLL_AT, SCROLL_SYNC, SCROLL_TO, ToHost, type TreeRow } from '../messages';

  let { route, onclose, env = EMPTY_ENV }: { route: string; onclose: () => void; env?: PropEnv } = $props();

  const SHOT_SCALE = 1;
  const SHOT_MAX_HEIGHT = 6000;
  const SETTLE_MS = 400;

  const target = $derived(trees.compare!);
  const basePreview = $derived(previewOf(target.base.path));
  const treePreview = $derived(previewOf(target.tree.path));
  const peekedPaths = $derived(Object.values(trees.peeked).flatMap((each) => (each.path ? [each.path] : [])));
  const reading = $derived(reviewOf(target.base, target.tree));
  const review = $derived(trees.review && reading && trees.review.path === reading.path && trees.review.base === reading.base ? trees.review : null);
  const mergeable = $derived(mergeOf(target.base, target.tree, peekedPaths));
  const discardSides = $derived([target.base, target.tree].filter((row) => discardable(row, peekedPaths)));
  const choices = $derived(choicesOf(trees.view, peekedPaths));

  const component = $derived(target.component);
  const scopeOf = (row: TreeRow) => (row.path ? trees.scopes[row.path] : undefined);
  const absent = (row: TreeRow) => component !== undefined && missingOn(scopeOf(row));
  const files = $derived(review && component ? inScope(review.files, [scopeOf(target.base) ?? [], scopeOf(target.tree) ?? []]) : (review?.files ?? []));

  let shared = $state(trees.compare?.route ?? route);
  let props = $state<Record<string, unknown>>(trees.compare?.component?.props ?? {});
  let controls = $state<PropControl[] | null>(null);
  let propsOpen = $state(false);
  let diffing = $state(false);
  let measuring = $state(false);
  let measured = $state<{ share: number; changed: number } | null>(null);
  let diffError = $state('');
  let ask = $state<Ask>(Ask.None);
  let discarding = $state<TreeRow | null>(null);
  let waiting = $state<{ side: Side; branch: string } | null>(null);
  let sideNote = $state('');
  let root: HTMLElement | undefined = $state();
  let overlay: HTMLCanvasElement | undefined = $state();

  const urlOf = (base: string | null | undefined) => (component ? componentUrlOf(base, component, props) : base ? `${base.replace(/\/$/, '')}${shared}` : '');

  function setProps(next: Record<string, unknown>) {
    props = next;
  }

  function change(name: string, value: PropValue | undefined) {
    const { [name]: _gone, ...rest } = props;
    props = value === undefined ? rest : { ...rest, [name]: value };
  }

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
    const status = statusOf(event.data);
    status && status.kind !== 'failed' && status.controls && (controls = status.controls as unknown as PropControl[]);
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
    window.addEventListener('message', heard);

    return () => {
      window.removeEventListener('message', heard);
      peekedPaths.length > 0 && toHost({ kind: ToHost.TreeUnpeek, paths: peekedPaths });
      trees.peeked = {};
      trees.scopes = {};
    };
  });

  $effect(() => {
    toHost({ kind: ToHost.TreeCompare, paths: [target.base.path!, target.tree.path!] });
    reading && toHost({ kind: ToHost.TreeReview, base: reading.base, path: reading.path });
  });

  $effect(() => {
    component && toHost({ kind: ToHost.TreeScope, file: component.file, paths: [target.base.path!, target.tree.path!] });
  });

  const put = (side: Side, row: TreeRow) => (trees.compare = { ...trees.compare!, [side === Side.Base ? 'base' : 'tree']: row });

  function choose(side: Side, row: TreeRow) {
    sideNote = '';
    if (row.path === target.base.path || row.path === target.tree.path) {
      row.path === (side === Side.Base ? target.tree.path : target.base.path) && (trees.compare = swapped(trees.compare!));

      return;
    }
    if (row.path) {
      put(side, row);

      return;
    }

    const known = trees.peeked[row.branch];
    if (known?.path) {
      put(side, { ...row, path: known.path });

      return;
    }

    trees.peeked = Object.fromEntries(Object.entries(trees.peeked).filter(([branch]) => branch !== row.branch));
    waiting = { side, branch: row.branch };
    toHost({ kind: ToHost.TreePeek, branch: row.branch });
  }

  $effect(() => {
    const found = waiting ? trees.peeked[waiting.branch] : undefined;
    if (!waiting || !found) {
      return;
    }

    const row = trees.view?.trees.find((each) => each.branch === waiting!.branch);
    found.path && row ? put(waiting.side, { ...row, path: found.path }) : (sideNote = found.reason ?? `Could not open ${waiting.branch}.`);
    waiting = null;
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
    if (!before || !after) {
      measuring = false;

      return;
    }

    const found = await diffOffThread(before, after);
    measuring = false;
    if (!found) {
      return;
    }

    measured = { share: found.share, changed: found.changed };
    diffing = true;
    await Promise.resolve();
    if (overlay) {
      overlay.width = found.overlay.width;
      overlay.height = found.overlay.height;
      overlay.getContext('2d')!.putImageData(new ImageData(found.overlay.data, found.overlay.width, found.overlay.height), 0, 0);
    }
  }

  const merge = (mode: MergeMode) => (mergeable && toHost({ kind: ToHost.TreeMerge, base: mergeable.into.branch, path: mergeable.source.path!, mode }), (ask = Ask.None));

  const discard = (force: boolean) => (discarding && toHost({ kind: ToHost.TreeDiscard, path: discarding.path!, force }), (ask = Ask.None));

  const askDiscard = (row: TreeRow) => ((discarding = row), (ask = Ask.Discard));

  $effect(() => {
    if (!discarding || trees.note?.path !== discarding.path) {
      return;
    }
    if (trees.note.outcome === BranchOutcome.Failed && trees.note.text.includes('Discard anyway')) {
      ask = Ask.DiscardUnmerged;
    }
  });

  const gone = $derived([target.base, target.tree].some((row) => row.path && !peekedPaths.includes(row.path) && !trees.view?.trees.some((each) => each.path === row.path)));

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
    {#if component}
      <span class="component-name" data-testid="compare-component">{component.name}</span>
      {#if component.variants.length > 1}
        <select class="props-pick" aria-label="Variant" data-testid="compare-variant" onchange={(e) => setProps(component.variants[Number(e.currentTarget.value)].props)}>
          {#each component.variants as variant, index (index)}<option value={index} selected={JSON.stringify(variant.props) === JSON.stringify(props)}>{variant.label}</option>{/each}
        </select>
      {/if}
      {#if controls}
        <button type="button" class="chip" class:on={propsOpen} aria-expanded={propsOpen} data-testid="compare-props" onclick={() => (propsOpen = !propsOpen)}>Props</button>
      {/if}
    {:else}
      <label class="route">Route <input type="text" bind:value={shared} aria-label="Route" data-testid="compare-route" /></label>
    {/if}
    <button type="button" class="chip" class:on={diffing} disabled={measuring} data-testid="compare-diff" onclick={toggleDiff}>{measuring ? 'Measuring…' : diffing ? 'Hide pixel diff' : 'Pixel diff'}</button>
    {#if measured && diffing}<span class="stat" data-testid="compare-stat">{percent(measured.share)} of pixels changed</span>{/if}
    {#if diffError}<span class="stat err">{diffError}</span>{/if}
    <span class="grow"></span>
    <button type="button" class="icon" aria-label="Close compare" data-testid="compare-close" onclick={onclose}><X size={14} /></button>
  </header>
  {#if component && controls && propsOpen}
    <div class="props-panel" data-testid="compare-props-panel">
      {#each shownControls(controls) as control (control.name)}
        <PropRow {control} value={props[control.name]} {env} edited={control.name in props} onchange={(value) => change(control.name, value)} onreset={() => change(control.name, undefined)} />
      {/each}
    </div>
  {/if}
  <div class="body">
    <div class="panes" class:hidden={diffing}>
      {#each [{ side: Side.Base, row: target.base, preview: basePreview }, { side: Side.Tree, row: target.tree, preview: treePreview }] as pane (pane.side)}
        <div class="pane" data-testid="compare-pane" data-side={pane.side}>
          <div class="label" data-testid="compare-label">
            <DropdownMenu.Root>
              <DropdownMenu.Trigger class="side-pick" data-testid="compare-side-pick" aria-label="Choose the {pane.side === Side.Base ? 'left' : 'right'} version">{pane.row.branch}<ChevronDown size={12} /></DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content class="dropdown-menu" side="bottom" align="start" sideOffset={6} data-testid="compare-side-menu">
                  {#each choices as choice (choice.row.branch)}
                    <DropdownMenu.Item class="dropdown-item" disabled={choice.reason !== null} title={choice.reason ?? undefined} data-testid="compare-side-item" data-branch={choice.row.branch} onSelect={() => choose(pane.side, choice.row)}><span>{choice.row.branch}</span><span class="kind">{choice.kind}</span></DropdownMenu.Item>
                  {/each}
                  <DropdownMenu.Item class="dropdown-item" data-testid="compare-swap" onSelect={() => (trees.compare = swapped(trees.compare!))}><ArrowLeftRight size={13} /><span>Swap sides</span></DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
            <span>{kindOf(pane.row, peekedPaths)}</span>
          </div>
          {#if absent(pane.row)}
            <div class="wait" data-testid="compare-missing">{component?.name} does not exist in {pane.row.branch}.</div>
          {:else if waiting?.side === pane.side}
            <div class="wait" data-testid="compare-wait">Preparing {waiting.branch}…</div>
          {:else if pending(pane.preview?.state)}
            <div class="wait" data-testid="compare-wait">{pane.preview?.state === PreviewState.Failed ? `Preview failed: ${pane.preview.reason}` : 'Starting preview…'}</div>
          {:else}
            <iframe
              {...canvasFrame}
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
      <h3>{component ? `Files of ${component.name}` : 'Files changed'}</h3>
      {#if review}
        <p class="meta">{review.ahead} ahead, {review.behind} behind {review.base}</p>
        <ul data-testid="compare-files">
          {#each files as file (file.path)}
            <li><span class="path">{file.path}</span><span class="add">{file.added === null ? 'bin' : `+${file.added}`}</span><span class="del">{file.removed === null ? '' : `-${file.removed}`}</span></li>
          {:else}
            <li class="none">No changes against {review.base}</li>
          {/each}
        </ul>
      {:else}
        <p class="meta">Reading changes…</p>
      {/if}
      {#if sideNote}<p class="note err" data-testid="compare-side-note">{sideNote}</p>{/if}
      {#if trees.note && (trees.note.path === mergeable?.source.path || trees.note.path === discarding?.path)}<p class="note" data-testid="compare-note" class:err={trees.note.outcome !== BranchOutcome.Done}>{trees.note.text}</p>{/if}
      <div class="actions">
        {#if mergeable}<button type="button" class="primary" data-testid="compare-merge" disabled={!review || review.ahead === 0} onclick={() => (ask = Ask.Merge)}>Merge {mergeable.source.branch} into {mergeable.into.branch}</button>{/if}
        {#each discardSides as row (row.path)}<button type="button" class="danger" data-testid="compare-discard" data-branch={row.branch} onclick={() => askDiscard(row)}>Discard {row.branch}</button>{/each}
      </div>
    </aside>
  </div>
  {#if ask !== Ask.None}
    <div class="confirm" role="dialog" aria-modal="true" data-testid="compare-confirm">
      <div class="card">
        {#if ask === Ask.Merge && mergeable}
          <h4>Merge {mergeable.source.branch} into {mergeable.into.branch}?</h4>
          <p>{review?.files.length ?? 0} {review?.files.length === 1 ? "file changes" : "files change"} in {mergeable.into.branch}. {review && !review.canFastForward ? `${mergeable.into.branch} moved on, so only a merge commit works.` : 'A fast-forward keeps history linear.'}</p>
          <div class="buttons">
            <button type="button" onclick={() => (ask = Ask.None)}>Cancel</button>
            <button type="button" disabled={!review?.canFastForward} data-testid="confirm-ff" onclick={() => merge(MergeMode.FastForward)}>Fast-forward</button>
            <button type="button" class="primary" data-testid="confirm-merge" onclick={() => merge(MergeMode.Commit)}>Merge commit</button>
          </div>
        {:else if ask === Ask.Discard}
          <h4>Discard {discarding?.branch}?</h4>
          <p>Removes the worktree folder and deletes the branch. A branch with unmerged commits is kept unless you confirm again.</p>
          <div class="buttons">
            <button type="button" onclick={() => (ask = Ask.None)}>Cancel</button>
            <button type="button" class="danger" data-testid="confirm-discard" onclick={() => discard(false)}>Discard</button>
          </div>
        {:else}
          <h4>{discarding?.branch} has unmerged work</h4>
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
    container-type: inline-size;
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

  .component-name {
    font-family: ui-monospace, Menlo, monospace;
    color: var(--ui-text-2);
  }

  .props-panel {
    --label-w: 72px;
    position: absolute;
    top: 44px;
    left: 12px;
    z-index: 3;
    width: 320px;
    max-height: 60%;
    overflow-y: auto;
    padding: 8px 0;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 8%, transparent), 0 4px 18px color-mix(in srgb, #000 16%, transparent);
    font-size: var(--ui-text-sm);
  }

  .props-pick {
    height: 24px;
    border: 1px solid var(--ui-line-strong);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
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

  @container (max-width: 720px) {
    .body {
      flex-direction: column;
      overflow: auto;
    }

    .panes {
      flex: none;
      height: 70%;
    }

    .review {
      width: auto;
    }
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

  :global(.side-pick) {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 22px;
    padding: 0 6px;
    margin-left: -6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  :global(.side-pick:hover),
  :global(.side-pick[data-state='open']) {
    background: var(--ui-input);
  }

  .kind {
    margin-left: auto;
    padding-left: 16px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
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
