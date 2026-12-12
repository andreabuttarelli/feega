<script lang="ts">
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import type { AgentDef } from '../agents/agent-def';
  import { ai } from './ai-state.svelte';

  type Props = { def: AgentDef; onsave: (def: AgentDef) => void; onremove: (def: AgentDef) => void };

  let { def, onsave, onremove }: Props = $props();

  const providers = $derived(ai.agents.filter((agent) => agent.installed));
</script>

<div class="settings" data-testid="agent-settings">
  <label class="field">Name<input type="text" value={def.name} data-testid="def-name" onchange={(e) => onsave({ ...def, name: e.currentTarget.value.trim() || def.name })} /></label>
  <label class="field">Role<input type="text" value={def.role} data-testid="def-role" onchange={(e) => onsave({ ...def, role: e.currentTarget.value })} /></label>
  <label class="field">Runs on
    <select value={def.provider} data-testid="def-provider" onchange={(e) => onsave({ ...def, provider: e.currentTarget.value })}>
      {#each providers as provider (provider.id)}<option value={provider.id}>{provider.label}</option>{/each}
      {#if !providers.some((provider) => provider.id === def.provider)}<option value={def.provider}>{def.provider}</option>{/if}
    </select>
  </label>
  <label class="field">Instructions<textarea rows="9" value={def.instructions} data-testid="def-instructions" onchange={(e) => onsave({ ...def, instructions: e.currentTarget.value })}></textarea></label>
  <button type="button" class="del" data-testid="agent-delete" onclick={() => onremove(def)}><Trash2 size={12} /> Delete agent</button>
</div>

<style>
  .settings {
    flex: 1;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: var(--ui-text-xs);
    color: var(--ui-text-3);
  }

  input,
  select,
  textarea {
    padding: 6px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  textarea {
    resize: vertical;
  }

  .del {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .del:hover {
    color: var(--ui-text);
    background: var(--ui-hover);
  }
</style>
