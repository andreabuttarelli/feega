<script lang="ts">
  import { Popover } from 'bits-ui';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { SkillLoad, type AgentTools } from '../host/ai/agent-tools-types';
  import { SEARCH_FROM, matching, mcpLine, mcpNote, skillsLine } from './agent-tools-view';

  type Props = { tools: AgentTools | undefined };
  type Entry = { name: string; where: string; how: string };
  type Kind = 'skills' | 'mcp';

  let { tools }: Props = $props();

  let query = $state('');

  const HOW: Record<SkillLoad, string> = { [SkillLoad.Itself]: 'loaded by the agent', [SkillLoad.Listed]: 'listed by Feega' };

  const skills = $derived<Entry[]>((tools?.skills ?? []).map((skill) => ({ name: skill.name, where: skill.where, how: HOW[skill.load] })));
  const servers = $derived<Entry[]>((tools?.mcp ?? []).map((server) => ({ name: server.name, where: server.source, how: server.status })));
  const shown = (entries: Entry[]) => matching(entries, query);
</script>

{#snippet menu(kind: Kind, line: string, note: string, entries: Entry[])}
  {#if entries.length === 0}
    <div class="line" data-testid="tools-{kind}">{line}</div>
  {:else}
    <Popover.Root onOpenChange={() => (query = '')}>
      <Popover.Trigger class="line" data-testid="tools-{kind}">
        <span class="grow">{line}</span>
        {#if note}<span class="note" data-testid="tools-{kind}-note">{note}</span>{/if}
        <ChevronRight size={12} />
      </Popover.Trigger>
        <Popover.Content class="review-popover tools-popover" side="top" align="start" sideOffset={6} collisionPadding={8} data-testid="tools-{kind}-popover">
          {#if entries.length > SEARCH_FROM}
            <input type="text" class="search" placeholder="Search" bind:value={query} data-testid="tools-search" />
          {/if}
          <div class="list">
            {#each shown(entries) as entry (entry.where + entry.name)}
              <div class="row" data-testid={kind === 'skills' ? 'tool-skill' : 'tool-mcp'}><span class="name">{entry.name}</span><span class="where">{entry.where}</span><span class="how">{entry.how}</span></div>
            {/each}
          </div>
        </Popover.Content>
    </Popover.Root>
  {/if}
{/snippet}

{#if tools}
  <div class="tools" data-testid="agent-tools">
    {@render menu('skills', skillsLine(skills.length), '', skills)}
    {@render menu('mcp', mcpLine(tools.mcp), mcpNote(tools.mcp), servers)}
  </div>
{/if}

<style>
  .tools {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .tools :global(.line) {
    display: flex;
    align-items: center;
    gap: 8px;
    height: var(--ui-hit, 28px);
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    text-align: left;
  }

  .tools :global(button.line) {
    cursor: pointer;
  }

  .grow {
    flex: 1;
  }

  .note {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  :global(.review-popover.tools-popover) {
    z-index: 40;
    box-sizing: border-box;
    width: var(--bits-popover-anchor-width);
    max-width: 100%;
    overflow-x: hidden;
    gap: 8px;
  }

  .search {
    box-sizing: border-box;
    width: 100%;
    height: var(--ui-hit, 28px);
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    outline: none;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    max-height: 280px;
    overflow-y: auto;
  }

  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 8px;
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    font-size: var(--ui-text-sm);
  }

  .name {
    overflow: hidden;
    color: var(--ui-text);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .where,
  .how {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .how {
    grid-column: 1 / -1;
  }
</style>
