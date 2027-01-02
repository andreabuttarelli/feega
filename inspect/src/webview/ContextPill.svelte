<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Popover } from 'bits-ui';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Folder from '@lucide/svelte/icons/folder';
  import { PublishMark } from './publish-button';

  type Props = { project: string; branch: string | null; open: boolean; onopen: (open: boolean) => void; menu: Snippet; publishMark?: PublishMark };

  let { project, branch, open, onopen, menu, publishMark = PublishMark.None }: Props = $props();
</script>

<Popover.Root {open} onOpenChange={onopen}>
  <Popover.Trigger class="bar-pill context-pill" title={branch ? `${project} / ${branch}` : project} aria-label="Project and branch" data-testid="context-pill">
    <Folder size={14} /><span class="project" data-testid="project-name">{project}</span>{#if branch}<span class="slash">/</span><span class="branch">{branch}</span>{/if}{#if publishMark !== PublishMark.None}<span class="dot publish-dot {publishMark}" data-testid="publish-dot" data-mark={publishMark}></span>{/if}<ChevronDown size={12} />
  </Popover.Trigger>
  <Popover.Portal>
    <Popover.Content class="review-popover context-popover fm-kit" align="start" sideOffset={6} data-testid="context-popover">
      {@render menu()}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>

<style>
  :global(.context-pill) {
    --project-max: 140px;
    --branch-max: 112px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    -webkit-app-region: no-drag;
  }

  :global(.context-pill svg) {
    flex: none;
  }

  .project,
  .branch {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .project {
    max-width: var(--project-max);
  }

  .branch {
    max-width: var(--branch-max);
  }

  .slash {
    opacity: 0.45;
  }

  .publish-dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }

  .publish-dot.running {
    background: #ff5100;
  }

  .publish-dot.failed {
    background: #ff3b30;
  }

  :global(body:has(.chat-layout) .review-popover.context-popover) {
    box-sizing: border-box;
    width: 320px;
    max-height: 70vh;
    padding: 8px;
    overflow: auto;
    z-index: 90;
  }

  :global(body .context-popover .title) {
    white-space: normal;
    overflow-wrap: anywhere;
  }

  :global(body .context-popover .scrim) {
    display: none;
  }

  :global(body .context-popover .switcher) {
    position: static;
    width: auto;
    max-height: none;
    padding: 0;
    overflow: visible;
    background: none;
    box-shadow: none;
    animation: none;
  }
</style>
