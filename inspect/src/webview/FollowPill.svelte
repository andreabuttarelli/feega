<script lang="ts">
  import AgentAvatar from './AgentAvatar.svelte';
  import { Badge } from './agent-badge';
  import type { Who } from './agent-place';
  import { Following, type FollowState } from './follow';

  type Props = { follow: FollowState; agents: Who[]; onfollow: (agent: string) => void; onstop: () => void };

  const AVATAR_PX = 22;

  let { follow, agents, onfollow, onstop }: Props = $props();

  const current = $derived(agents.find(({ seed }) => seed === follow.agent));
  const engaged = $derived(follow.mode === Following.On || follow.mode === Following.Paused);
</script>

{#if agents.length > 0 && follow.mode !== Following.Asked}
  <div class="pill" data-testid="follow-pill" data-mode={follow.mode}>
    {#each agents as agent (agent.seed)}
      <button type="button" class="who" class:on={follow.mode === Following.On && follow.agent === agent.seed} aria-label="Follow {agent.name}" title="Follow {agent.name}" aria-pressed={follow.mode === Following.On && follow.agent === agent.seed} data-testid="follow-agent-{agent.seed}" onclick={() => onfollow(agent.seed)}>
        <AgentAvatar seed={agent.seed} provider={agent.provider} label={agent.provider} size={AVATAR_PX} badge={Badge.Hidden} />
      </button>
    {/each}
    {#if engaged && current && follow.mode === Following.On}
      <span>Following {current.name}</span>
      <button type="button" class="act" data-testid="follow-stop" onclick={onstop}>Stop</button>
    {:else if engaged && current}
      <button type="button" class="act" data-testid="follow-again" onclick={() => onfollow(current.seed)}>Follow again</button>
    {/if}
  </div>
{/if}

<style>
  .pill {
    position: relative;
    grid-column: 2;
    grid-row: 2;
    align-self: end;
    justify-self: center;
    z-index: 32;
    margin-bottom: 72px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 4px 6px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    white-space: nowrap;
    box-shadow: 0 4px 16px rgb(0 0 0 / 35%);
  }

  .who {
    display: grid;
    place-items: center;
    padding: 2px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    cursor: pointer;
  }

  .who.on {
    background: var(--ui-accent);
  }

  .act {
    height: 26px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .act:hover {
    background: var(--ui-input-hover);
  }
</style>
