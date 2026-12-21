<script lang="ts">
  import type { AgentDef } from '../agents/agent-def';
  import { ai } from './ai-state.svelte';
  import { ChatDetail, DETAIL_RULES } from '../chat-detail';
  import { chatDetail, chooseDetail } from './chat-detail.svelte';
  import AgentMemory from './AgentMemory.svelte';
  import AgentTools from './AgentTools.svelte';
  import { ToHost, type HostMessage } from '../messages';

  type Props = { def: AgentDef; onsave: (def: AgentDef) => void; onremove: (def: AgentDef) => void; tohost?: (message: HostMessage) => void };

  let { def, onsave, onremove, tohost = () => undefined }: Props = $props();

  $effect(() => tohost({ kind: ToHost.AgentToolsAsk, agent: def.provider }));

  const providers = $derived(ai.agents.filter((agent) => agent.installed));
</script>

<div class="settings" data-testid="agent-settings">
  <div class="row"><label for="def-name">Name</label><input id="def-name" type="text" value={def.name} data-testid="def-name" onchange={(e) => onsave({ ...def, name: e.currentTarget.value.trim() || def.name })} /></div>
  <div class="row"><label for="def-role">Role</label><input id="def-role" type="text" value={def.role} data-testid="def-role" onchange={(e) => onsave({ ...def, role: e.currentTarget.value })} /></div>
  <div class="row">
    <label for="def-provider">Runs on</label>
    <select id="def-provider" value={def.provider} data-testid="def-provider" onchange={(e) => onsave({ ...def, provider: e.currentTarget.value })}>
      {#each providers as provider (provider.id)}<option value={provider.id}>{provider.label}</option>{/each}
      {#if !providers.some((provider) => provider.id === def.provider)}<option value={def.provider}>{def.provider}</option>{/if}
    </select>
  </div>
  <div class="row"><label for="def-instructions">Instructions</label><textarea id="def-instructions" value={def.instructions} data-testid="def-instructions" onchange={(e) => onsave({ ...def, instructions: e.currentTarget.value })}></textarea></div>
  <div class="row">
    <span class="caption" id="detail-label">Chat detail</span>
    <div class="levels" role="radiogroup" aria-labelledby="detail-label">
      {#each Object.values(ChatDetail) as level (level)}
        <button type="button" role="radio" class:on={chatDetail.level === level} aria-checked={chatDetail.level === level} data-testid="chat-detail-{level}" onclick={() => chooseDetail(level)}>{DETAIL_RULES[level].label}</button>
      {/each}
    </div>
  </div>
  <AgentTools tools={ai.tools[def.provider]} />
  <AgentMemory slug={def.slug} name={def.name} view={ai.memory[def.slug]} {tohost} />
  <button type="button" class="del" data-testid="agent-delete" onclick={() => onremove(def)}>Delete agent</button>
</div>

<style>
  .settings {
    flex: 1;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 16px 0;
  }

  .row {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  label,
  .caption {
    font-size: var(--ui-text-xs);
    color: var(--ui-text-3);
  }

  input,
  select,
  textarea {
    box-sizing: border-box;
    width: 100%;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    outline: none;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  input,
  select {
    height: var(--ui-hit, 28px);
  }

  textarea {
    min-height: 96px;
    padding: 8px;
    resize: none;
    field-sizing: content;
  }

  input:focus-visible,
  select:focus-visible,
  textarea:focus-visible {
    box-shadow: 0 0 0 1px var(--ui-accent);
  }

  .levels {
    display: flex;
    gap: 2px;
    height: var(--ui-hit, 28px);
    padding: 2px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .levels button {
    flex: 1;
    min-width: 0;
    padding: 0 8px;
    border: 0;
    border-radius: 3px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .levels button.on {
    background: var(--ui-bg, var(--ui-input));
    color: var(--ui-text);
    box-shadow: 0 0 0 1px var(--ui-border, rgba(127, 127, 127, 0.3));
  }

  .del {
    align-self: flex-start;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .del:hover {
    color: var(--ui-text);
  }
</style>
