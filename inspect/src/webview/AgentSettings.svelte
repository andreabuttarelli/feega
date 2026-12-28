<script lang="ts">
  import type { AgentDef } from '../agents/agent-def';
  import { ai } from './ai-state.svelte';
  import { ChatDetail, DETAIL_RULES } from '../chat-detail';
  import { chatDetail, chooseDetail } from './chat-detail.svelte';
  import AgentMemory from './AgentMemory.svelte';
  import AgentGoals from './AgentGoals.svelte';
  import AgentNeverAgain from './AgentNeverAgain.svelte';
  import AgentTools from './AgentTools.svelte';
  import { ToHost, type HostMessage } from '../messages';
  import CompactChoice from './CompactChoice.svelte';
  import { CompactChoice as Kind } from '../host/ai/auto-compact';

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
  <div class="row">
    <span class="caption" id="helpers-label">Helpers may use</span>
    {#each providers as provider (provider.id)}
      {@const on = provider.helpers !== false}
      <div class="helper" data-testid="helper-row-{provider.id}">
        <span class="grow">{provider.label}{#if provider.billing === 'by use'}<span class="note">billed by use</span>{:else if provider.billing === 'checking'}<span class="note">checking</span>{/if}</span>
        <div class="levels small" role="radiogroup" aria-label="{provider.label} for helpers">
          {#each [false, true] as allowed (allowed)}
            <button type="button" role="radio" class:on={on === allowed} aria-checked={on === allowed} data-testid="helper-{provider.id}-{allowed ? 'on' : 'off'}" onclick={() => tohost({ kind: ToHost.AiHelper, provider: provider.id, allowed })}>{allowed ? 'On' : 'Off'}</button>
          {/each}
        </div>
      </div>
    {/each}
  </div>
  <div class="row">
    <span class="caption" id="compact-label">Compact at</span>
    <div class="helper" data-testid="compact-row-all">
      <span class="grow">All agents</span>
      <CompactChoice setting={ai.compact.all} limit={ai.usage?.size ?? null} supported={true} who="the agent" testid="compact-all" onchange={(setting) => tohost({ kind: ToHost.AiCompact, target: { scope: 'all' }, setting })} />
    </div>
    {#each providers as provider (provider.id)}
      <div class="helper" data-testid="compact-row-{provider.id}">
        <span class="grow">{provider.label}</span>
        <CompactChoice setting={ai.compact.providers[provider.id] ?? { kind: Kind.Agent }} limit={ai.usage?.size ?? null} supported={provider.compacts === true} who={provider.label} testid="compact-{provider.id}" onchange={(setting) => tohost({ kind: ToHost.AiCompact, target: { scope: 'provider', provider: provider.id }, setting })} />
      </div>
    {/each}
    <p class="note-line" data-testid="compact-when">Applies the next time an agent starts. Chats already running keep their limit.</p>
  </div>
  <AgentTools tools={ai.tools[def.provider]} />
  <AgentMemory slug={def.slug} name={def.name} view={ai.memory[def.slug]} {tohost} />
  <AgentGoals goals={ai.goals} refused={ai.goalsRefused} {tohost} />
  <AgentNeverAgain entries={ai.neverAgain} {tohost} />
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

  .helper {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--ui-text-sm);
    color: var(--ui-text);
  }

  .grow {
    flex: 1;
    min-width: 0;
  }

  .note-line {
    margin: 4px 0 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .note {
    margin-left: 6px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .levels.small {
    width: 96px;
    flex: none;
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
