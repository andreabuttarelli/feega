<script lang="ts">
  import { Popover } from 'bits-ui';
  import { holdOpen } from './open-panels';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Check from '@lucide/svelte/icons/check';
  import Folder from '@lucide/svelte/icons/folder';
  import type { Layout, Project } from '../host/workspace-model';

  type Props = { workspace: { layout: Layout; projects: Project[]; current: string | null } | null; onpick: (path: string) => void; inline?: boolean };

  let { workspace, onpick, inline = false }: Props = $props();

  let open = $state(false);

  $effect(() => {
    if (!open) {
      return;
    }

    return holdOpen({ close: () => (open = false) });
  });

  const current = $derived(workspace?.projects.find((project) => project.path === workspace.current) ?? workspace?.projects[0]);

  function pick(path: string) {
    open = false;
    onpick(path);
  }
</script>

{#snippet apps(projects: Project[], chosen: string)}
        <ul class="list">
          {#each projects as project (project.path)}
            {@const here = project.path === chosen}
            <li>
              <button type="button" class="row" class:current={here} disabled={here} data-testid="project-item" data-project={project.path} onclick={() => pick(project.path)}>
                <span class="mark">{#if here}<Check size={12} />{/if}</span>
                <span class="grow"><span class="title">{project.name}</span><span class="meta">{project.path || '.'}</span></span>
                <span class="meta">{project.framework}</span>
              </button>
            </li>
          {/each}
        </ul>
{/snippet}

{#if workspace && current && inline}
  {@render apps(workspace.projects, current.path)}
{:else if workspace && current}
  <Popover.Root bind:open>
    <Popover.Trigger class="project-trigger" title="Switch project" aria-label={`Project ${current.name}`} data-testid="project-button">
      <Folder size={12} /><span class="project-name" data-testid="project-name">{current.name}</span><ChevronDown size={12} class="project-chevron" />
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content class="review-popover project-popover" align="start" sideOffset={4} data-testid="project-popover">
        {@render apps(workspace.projects, current.path)}
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
{/if}

<style>
  :global(.project-trigger) {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    box-sizing: border-box;
    width: calc(100% - 16px);
    height: 28px;
    margin: 6px 8px;
    padding: 0 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  :global(.project-trigger:hover),
  :global(.project-trigger[data-state='open']) {
    border-color: var(--ui-field-border-hover);
    background: var(--ui-input-hover);
  }

  :global(.project-trigger:focus-visible) {
    outline: 1px solid var(--ui-accent);
    outline-offset: 1px;
  }

  :global(.project-chevron) {
    flex: none;
    margin-left: auto;
    color: var(--ui-text-3);
  }

  .project-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  :global(.project-popover) {
    box-sizing: border-box;
    width: 280px;
    max-width: calc(100vw - 16px);
  }

  .list {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 5px 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .row:hover:not(:disabled) {
    background: var(--ui-input);
  }

  .row:disabled {
    cursor: default;
    opacity: 1;
  }

  .mark {
    display: inline-flex;
    width: 14px;
    flex: none;
    justify-content: center;
    color: var(--ui-text-3);
  }

  .grow {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .meta {
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
