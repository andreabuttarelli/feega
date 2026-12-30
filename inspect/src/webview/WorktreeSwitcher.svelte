<script lang="ts">
  import { clickThrough } from './click-through';
  import { canvasFrame } from '../page-effects';
  import GitBranch from '@lucide/svelte/icons/git-branch';
  import Columns2 from '@lucide/svelte/icons/columns-2';
  import WorkingDot from './WorkingDot.svelte';
  import { toHost } from './host';
  import { ai } from './ai-state.svelte';
  import { activity, currentBranch, trees } from './worktree-panel.svelte';
  import { COMPARE_KEY_LABEL } from './compare-entry';
  import { isLive, otherBranches, switchable, thumbOf } from './worktree-switch';
  import { GitState, ToHost, type TreeRow } from '../messages';

  let { onclose, oncompare, onmanage }: { onclose: () => void; oncompare?: (row: TreeRow) => void; onmanage?: () => void } = $props();

  const THUMB_WIDTH = 1280;
  const THUMB_HEIGHT = 800;
  const THUMB_SCALE = 0.075;
  const MAX_THUMBS = 6;
  const ROW_LIMIT = 40;
  const OTHERS_SHOWN = 6;

  let seen = $state<string[]>([]);
  let query = $state('');

  const all = $derived(switchable(trees.view));
  const needle = $derived(query.trim().toLowerCase());
  const rows = $derived(needle ? all.filter((row) => row.branch.toLowerCase().includes(needle)) : all.slice(0, ROW_LIMIT));
  const others = $derived(otherBranches(trees.view).filter((name) => name.toLowerCase().includes(needle)).slice(0, needle ? ROW_LIMIT : OTHERS_SHOWN));
  const failed = $derived(trees.view !== null && trees.view.state !== GitState.Ready && trees.view.state !== GitState.Off);

  const retry = () => {
    trees.view = null;
    toHost({ kind: ToHost.Trees });
  };

  $effect(() => {
    toHost({ kind: ToHost.Trees });
  });

  $effect(() => {
    const paths = rows.flatMap((row) => (row.path && (row.primary || row.current || isLive(row, ai.chats)) ? [row.path] : []));
    paths.length > 0 && toHost({ kind: ToHost.TreeWarm, paths });
  });

  function visible(node: HTMLElement, path: string) {
    const watch = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting ? [...new Set([...seen, path])] : seen.filter((each) => each !== path);
    });
    watch.observe(node);

    return { destroy: () => (watch.disconnect(), (seen = seen.filter((each) => each !== path))) };
  }

  const thumbs = $derived(seen.slice(0, MAX_THUMBS));

  function pick(row: TreeRow) {
    onclose();
    row.path && !row.current && toHost({ kind: ToHost.TreeOpen, path: row.path });
  }

  function look(branch: string) {
    onclose();
    toHost({ kind: ToHost.GitSwitch, name: branch });
  }

  function compare(row: TreeRow) {
    onclose();
    oncompare?.(row);
  }

  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onclose();
    }
  }

  const goOn = clickThrough();
</script>

<svelte:window onkeydowncapture={keydown} />

<button type="button" class="scrim" aria-label="Close worktrees" data-testid="switcher-scrim" onclick={(event) => (onclose(), void goOn(event))}></button>
<section class="switcher" data-testid="worktree-switcher" aria-label="Switch worktree">
  <header><span>Worktrees</span><kbd title="Next and previous worktree. {COMPARE_KEY_LABEL} compares with {currentBranch()}">⌥[ ⌥]  {COMPARE_KEY_LABEL}</kbd></header>
  <input class="search" type="text" placeholder="Search branches" aria-label="Search branches" data-testid="switcher-search" bind:value={query} />
  {#if trees.view === null}
    <p class="quiet" data-testid="switcher-loading">Loading…</p>
  {:else if failed}
    <p class="quiet" role="alert" data-testid="switcher-problem">Git did not answer. <button type="button" class="retry" data-testid="switcher-retry" onclick={retry}>Retry</button></p>
  {/if}
  {#each rows as row (row.branch)}
    {@const url = thumbs.includes(row.path ?? '') ? thumbOf(trees.previews, row.path) : null}
    {@const doing = row.path ? activity.latest[row.path] : undefined}
    <div class="item">
    <button type="button" class="row" class:current={row.current} data-testid="switcher-row" data-branch={row.branch} data-live={isLive(row, ai.chats) ? 'on' : 'off'} onclick={() => pick(row)}>
      <span class="thumb" use:visible={row.path ?? ''} data-testid="switcher-thumb">
        {#if url}<iframe {...canvasFrame} title="{row.branch} preview" src={url} tabindex="-1" loading="lazy" style={`width:${THUMB_WIDTH}px;height:${THUMB_HEIGHT}px;transform:scale(${THUMB_SCALE})`}></iframe>{:else}<GitBranch size={14} />{/if}
      </span>
      <span class="text">
        <span class="line"><span class="name">{row.branch}</span>{#if isLive(row, ai.chats)}<span class="dot" data-testid="switcher-live"><WorkingDot /></span>{/if}</span>
        <span class="sub">{doing ? doing.what : row.current ? 'You are here' : (row.chats[0]?.title ?? (isLive(row, ai.chats) ? 'Agent working' : 'No agent'))}</span>
      </span>
    </button>
    {#if oncompare && !row.current && row.path}<button type="button" class="cmp" aria-label="Compare {row.branch} with {currentBranch()}" title="Compare with {currentBranch()}" data-testid="switcher-compare" data-branch={row.branch} onclick={() => compare(row)}><Columns2 size={14} /></button>{/if}
    </div>
  {/each}
  {#if others.length > 0}
    <p class="quiet group">Other branches</p>
    {#each others as name (name)}
      <button type="button" class="row" data-testid="switcher-branch" data-branch={name} onclick={() => look(name)}><GitBranch size={13} /><span class="name">{name}</span></button>
    {/each}
  {/if}
  {#if onmanage}
    <button type="button" class="manage" data-testid="switcher-manage" onclick={onmanage}>Manage worktrees</button>
  {/if}
</section>

<style>
  .scrim {
    position: fixed;
    z-index: 30;
    inset: 0;
    border: 0;
    padding: 0;
    background: none;
    cursor: default;
  }

  .switcher {
    position: absolute;
    z-index: 31;
    top: calc(100% + 6px);
    left: 0;
    width: 280px;
    max-height: 70vh;
    padding: 6px;
    overflow: auto;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-panel);
    box-shadow:
      0 0 0 1px var(--ui-divider),
      0 12px 32px rgb(0 0 0 / 0.32);
    color: var(--ui-text);
    animation: pop 160ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 8px 6px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  kbd {
    font: inherit;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 6px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .search {
    box-sizing: border-box;
    width: 100%;
    height: 26px;
    margin-bottom: 4px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    outline: none;
  }

  .quiet {
    margin: 0;
    padding: 4px 8px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .group {
    padding-top: 10px;
  }

  .retry {
    border: 0;
    background: none;
    color: var(--ui-accent);
    font: inherit;
    cursor: pointer;
  }

  .item {
    position: relative;
  }

  .cmp {
    position: absolute;
    top: 50%;
    right: 8px;
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    transform: translateY(-50%);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
    color: var(--ui-text-2);
    opacity: 0;
    cursor: pointer;
  }

  .item:hover .cmp,
  .cmp:focus-visible {
    opacity: 1;
  }

  .cmp:hover,
  .cmp:focus-visible {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .row:hover {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  .row.current {
    background: color-mix(in srgb, var(--ui-accent) 16%, transparent);
    color: var(--ui-text);
  }

  .thumb {
    position: relative;
    display: grid;
    flex: none;
    place-items: center;
    width: 96px;
    height: 60px;
    overflow: hidden;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-3);
  }

  .thumb iframe {
    position: absolute;
    top: 0;
    left: 0;
    border: 0;
    transform-origin: 0 0;
    background: #fff;
    pointer-events: none;
  }

  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .line {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .name {
    overflow: hidden;
    font-family: var(--vscode-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .dot {
    display: grid;
    flex: none;
    place-items: center;
  }

  .sub {
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .manage {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 32px;
    margin-top: 6px;
    border: 0;
    border-top: 1px solid var(--ui-divider);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .manage:hover {
    color: var(--ui-text);
  }

  @keyframes pop {
    from {
      transform: translateY(-4px);
    }
  }
</style>
