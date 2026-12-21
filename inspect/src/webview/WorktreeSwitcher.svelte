<script lang="ts">
  import GitBranch from '@lucide/svelte/icons/git-branch';
  import WorkingDot from './WorkingDot.svelte';
  import { toHost } from './host';
  import { ai } from './ai-state.svelte';
  import { activity, trees } from './worktree-panel.svelte';
  import { isLive, switchable, thumbOf } from './worktree-switch';
  import { ToHost, type TreeRow } from '../messages';

  let { onclose }: { onclose: () => void } = $props();

  const THUMB_WIDTH = 1280;
  const THUMB_HEIGHT = 800;
  const THUMB_SCALE = 0.075;
  const MAX_THUMBS = 6;

  let seen = $state<string[]>([]);

  const rows = $derived(switchable(trees.view));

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

  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onclose();
    }
  }
</script>

<svelte:window onkeydowncapture={keydown} />

<button type="button" class="scrim" aria-label="Close worktrees" data-testid="switcher-scrim" onclick={onclose}></button>
<section class="switcher" data-testid="worktree-switcher" aria-label="Switch worktree">
  <header><span>Worktrees</span><kbd title="Next and previous worktree">⌥[ ⌥]</kbd></header>
  {#each rows as row (row.branch)}
    {@const url = thumbs.includes(row.path ?? '') ? thumbOf(trees.previews, row.path) : null}
    {@const doing = row.path ? activity.latest[row.path] : undefined}
    <button type="button" class="row" class:current={row.current} data-testid="switcher-row" data-branch={row.branch} data-live={isLive(row, ai.chats) ? 'on' : 'off'} onclick={() => pick(row)}>
      <span class="thumb" use:visible={row.path ?? ''} data-testid="switcher-thumb">
        {#if url}<iframe title="{row.branch} preview" src={url} tabindex="-1" loading="lazy" style={`width:${THUMB_WIDTH}px;height:${THUMB_HEIGHT}px;transform:scale(${THUMB_SCALE})`}></iframe>{:else}<GitBranch size={14} />{/if}
      </span>
      <span class="text">
        <span class="line"><span class="name">{row.branch}</span>{#if isLive(row, ai.chats)}<span class="dot" data-testid="switcher-live"><WorkingDot /></span>{/if}</span>
        <span class="sub">{doing ? doing.what : row.current ? 'You are here' : (row.chats[0]?.title ?? (isLive(row, ai.chats) ? 'Agent working' : 'No agent'))}</span>
      </span>
    </button>
  {/each}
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

  @keyframes pop {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
  }
</style>
