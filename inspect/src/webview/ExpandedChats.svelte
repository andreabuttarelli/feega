<script lang="ts">
  import { nameOf } from './chat-face';
  import { chatFaces } from './chat-faces.svelte';
  import { canvasFrame } from '../page-effects';
  import Minimize2 from '@lucide/svelte/icons/minimize-2';
  import PanelRight from '@lucide/svelte/icons/panel-right';
  import X from '@lucide/svelte/icons/x';
  import { Tooltip } from 'bits-ui';
  import type { ComponentProps } from 'svelte';
  import type { AgentDef } from '../agents/agent-def';
  import { Badge } from './agent-badge';
  import AgentAvatar from './AgentAvatar.svelte';
  import { AgentStatus } from './agent-status';
  import AiPanel from './AiPanel.svelte';
  import type { ChatState } from './ai-state.svelte';
  import type { ProjectRow } from './chat-list';
  import RailTip from './RailTip.svelte';
  import WorkingDot from './WorkingDot.svelte';

  type Shared = Pick<ComponentProps<typeof AiPanel>, 'context' | 'focusTick' | 'onclearcontext' | 'tohost' | 'capture' | 'onconnect'>;
  type Props = Shared & { rows: ProjectRow[]; defs: AgentDef[]; selected: string; store: ChatState; preview: string | null; previewOpen: boolean; onpreview: (open: boolean) => void; area: { x: number }; onselect: (row: ProjectRow) => void; oncollapse: () => void; onclose: () => void };

  const STATE_LABEL: Record<AgentStatus, string> = {
    [AgentStatus.NeedsReply]: 'Needs you',
    [AgentStatus.Working]: 'Working',
    [AgentStatus.Done]: 'Done',
    [AgentStatus.Idle]: 'Idle'
  };

  let { rows, defs, selected, store, preview, previewOpen, onpreview, area, onselect, oncollapse, onclose, ...shared }: Props = $props();

  const defOf = (slug: string) => defs.find((def) => def.slug === slug) ?? null;
  const current = $derived(defOf(selected));
  const waiting = $derived(rows.filter((row) => row.status === AgentStatus.NeedsReply));
  const others = $derived(rows.filter((row) => row.status !== AgentStatus.NeedsReply));
</script>

{#snippet item(row: ProjectRow)}
  {@const def = defOf(row.slug)}
  <button type="button" class="row" aria-current={row.id === store.chat ? 'true' : undefined} data-testid="expanded-row" data-slug={row.slug} data-chat={row.id} data-status={row.status} onclick={() => onselect(row)}>
    {#if def}<AgentAvatar seed={def.slug} provider={def.provider} label={def.provider} size={24} badge={Badge.Hidden} busy={row.status === AgentStatus.Working} />{/if}
    <span class="text">
      <span class="name">{def?.name ?? row.slug}</span>
      <span class="title">{row.title || nameOf(chatFaces.rows, row.id)}</span>
    </span>
    <span class="meta">
      <span class="state {row.status}">
        {#if row.status === AgentStatus.Working}<WorkingDot />{:else if row.status !== AgentStatus.Idle}<i class="dot {row.status}"></i>{/if}
        {STATE_LABEL[row.status]}
      </span>
      {#if row.branch}<span class="tree">{row.branch}</span>{/if}
    </span>
  </button>
{/snippet}

<Tooltip.Provider delayDuration={250}>
  <section class="expanded" class:with-preview={previewOpen} style:left="{area.x}px" data-testid="expanded-chats" aria-label="Chats">
    <nav class="list" aria-label="Open chats" data-testid="expanded-list">
      {#if waiting.length > 0}
        <h3>Needs you</h3>
        {#each waiting as row (row.id)}{@render item(row)}{/each}
        <h3>Other chats</h3>
      {:else}
        <h3>Chats</h3>
      {/if}
      {#each others as row (row.id)}{@render item(row)}{/each}
    </nav>

    <div class="chat" data-testid="expanded-chat">
      <AiPanel {store} title={current?.name ?? 'Agent'} seed={current?.slug} slug={current?.slug ?? null} {...shared}>
        {#snippet actions()}
          {#if !previewOpen}
            <RailTip label="Show app" side="bottom"><button type="button" class="icon float" aria-label="Show app" data-testid="preview-show" onclick={() => onpreview(true)}><PanelRight size={14} /></button></RailTip>
          {/if}
          <RailTip label="Back to window" side="bottom"><button type="button" class="icon float" aria-label="Back to window" data-testid="window-expand" onclick={oncollapse}><Minimize2 size={14} /></button></RailTip>
          <RailTip label="Close" side="bottom"><button type="button" class="icon float" aria-label="Close" data-testid="window-close" onclick={onclose}><X size={14} /></button></RailTip>
        {/snippet}
      </AiPanel>
    </div>

    {#if previewOpen}
      <aside class="preview" data-testid="expanded-preview">
        <header>
          <span>App</span>
          <button type="button" class="icon" aria-label="Close app" data-testid="preview-close" onclick={() => onpreview(false)}><X size={14} /></button>
        </header>
        {#if preview}<iframe {...canvasFrame} title="App preview" src={preview}></iframe>{:else}<p class="starting" data-testid="preview-starting">Starting the app for this worktree</p>{/if}
      </aside>
    {/if}
  </section>
</Tooltip.Provider>

<style>
  .expanded {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 1000;
    display: grid;
    grid-template-columns: 280px minmax(0, 1fr);
    background: var(--ui-panel);
    color: var(--ui-text);
    pointer-events: auto;
    animation: appear 160ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  .expanded.with-preview {
    grid-template-columns: 280px minmax(0, 1fr) minmax(320px, 38%);
  }

  @keyframes appear {
    from {
      opacity: 0;
    }
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-height: 0;
    padding: 12px 8px;
    overflow-y: auto;
    background: var(--ui-panel);
    border-right: 1px solid var(--ui-divider);
  }

  h3 {
    margin: 8px 8px 4px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 500;
  }

  h3:first-child {
    margin-top: 0;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .row:hover {
    background: var(--ui-hover);
  }

  .row[aria-current='true'] {
    background: var(--ui-input);
  }

  .row[aria-current='true'] .name {
    font-weight: 600;
  }

  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .name {
    font-size: var(--ui-text-sm);
    font-weight: 500;
  }

  .title {
    overflow: hidden;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .meta {
    display: flex;
    flex: none;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
  }

  .state {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    --working-dot-size: 6px;
  }

  .state.needs-reply {
    color: var(--ui-text);
  }

  .dot {
    width: 6px;
    height: 6px;
    box-sizing: border-box;
    border-radius: var(--ui-radius-full, 50%);
  }

  .dot.done {
    background: var(--ui-orange, #ff7a1a);
  }

  .dot.needs-reply {
    border: 2px solid var(--ui-orange, #ff7a1a);
  }

  .tree {
    max-width: 96px;
    overflow: hidden;
    color: var(--ui-text-2);
    font-family: var(--ui-mono);
    font-size: 10px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chat {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    background: var(--ui-panel);
  }

  .chat > :global(.ai) {
    flex: 1;
    min-height: 0;
  }

  .preview {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    border-left: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .preview header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: var(--rail-top, 40px);
    padding: 0 8px 0 12px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .starting {
    margin: 16px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .preview iframe {
    flex: 1;
    min-height: 0;
    border: 0;
    background: #fff;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    background: none;
    border-radius: var(--ui-radius-sm);
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .icon:hover {
    background: var(--ui-hover);
    color: var(--ui-text);
  }
</style>
