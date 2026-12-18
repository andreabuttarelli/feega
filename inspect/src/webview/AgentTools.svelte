<script lang="ts">
  import { SkillLoad, type AgentTools } from '../host/ai/agent-tools-types';

  type Props = { tools: AgentTools | undefined };

  let { tools }: Props = $props();

  const HOW: Record<SkillLoad, string> = { [SkillLoad.Itself]: 'loaded by the agent', [SkillLoad.Listed]: 'listed by Feega' };
</script>

{#if tools}
  <div class="tools" data-testid="agent-tools">
    <span class="caption">Skills</span>
    {#each tools.skills as skill (skill.where + skill.name)}
      <div class="row" data-testid="tool-skill"><span class="name">{skill.name}</span><span class="where">{skill.where}</span><span class="how">{HOW[skill.load]}</span></div>
    {:else}
      <p class="none">No skills found</p>
    {/each}
    <span class="caption">MCP servers</span>
    {#each tools.mcp as server (server.source + server.name)}
      <div class="row" data-testid="tool-mcp"><span class="name">{server.name}</span><span class="where">{server.source}</span><span class="how">{server.status}</span></div>
    {:else}
      <p class="none">No MCP servers found</p>
    {/each}
  </div>
{/if}

<style>
  .tools {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .caption {
    font-size: var(--ui-text-xs);
    color: var(--ui-text-3);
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

  .none {
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
  }
</style>
