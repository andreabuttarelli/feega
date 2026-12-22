<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { TreeActivity } from '../messages';
  import WorkingDot from './WorkingDot.svelte';
  import { STRIP_MS } from './worktree-switch';

  type Props = { item: TreeActivity | null; branch: string; follow: boolean; ontoggle: () => void; oncompare?: () => void };

  let { item, branch, follow, ontoggle, oncompare }: Props = $props();

  const TICK_MS = 1000;

  let clock = $state(Date.now());
  const timer = setInterval(() => (clock = Date.now()), TICK_MS);
  onDestroy(() => clearInterval(timer));

  const shown = $derived(item !== null && clock - item.at < STRIP_MS);
  const fileNote = $derived(item?.file && !item.what.includes(item.file) ? item.file : null);
</script>

{#if shown && item}
  <div class="strip" data-testid="live-strip" data-branch={branch} role="status">
    <WorkingDot />
    <span class="branch" data-testid="live-strip-branch">{branch}</span>
    <span class="what" data-testid="live-strip-what">{item.what}</span>
    {#if fileNote}<span class="file" data-testid="live-strip-file">{fileNote}</span>{/if}
    {#if oncompare}<button type="button" class="follow" data-testid="live-compare" title="Compare with main" onclick={oncompare}>Compare with main</button>{/if}
    <button type="button" class="follow" class:on={follow} aria-pressed={follow} data-testid="live-follow" title="Open the page the agent is editing" onclick={ontoggle}>Follow</button>
  </div>
{/if}

<style>
  .strip {
    position: absolute;
    top: 12px;
    left: 50%;
    z-index: 40;
    display: flex;
    align-items: center;
    gap: 8px;
    max-width: min(560px, calc(100% - 32px));
    height: 30px;
    padding: 0 6px 0 12px;
    transform: translateX(-50%);
    border-radius: var(--ui-radius-full, 999px);
    background: var(--ui-panel);
    box-shadow:
      0 0 0 1px var(--ui-divider),
      0 8px 24px rgb(0 0 0 / 0.28);
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
    animation: rise 220ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  .branch {
    flex: none;
    color: var(--ui-text-3);
    font-family: var(--vscode-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
  }

  .what {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .file {
    flex: none;
    color: var(--ui-text-2);
    font-family: var(--vscode-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
  }

  .follow {
    flex: none;
    height: 22px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-full, 999px);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    cursor: pointer;
  }

  .follow:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .follow.on {
    background: var(--ui-accent);
    color: var(--ui-accent-text, #fff);
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateX(-50%) translateY(-8px);
    }
  }
</style>
