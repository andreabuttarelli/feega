<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import AgentLogo from './AgentLogo.svelte';
  import { Asking, CREDITS, home, type HomeTalk } from './home.svelte';
  import ProductAsks from './product/ProductAsks.svelte';
  import { product } from './product/product.svelte';

  let { talk }: { talk: HomeTalk } = $props();
  let copied = $state<string | null>(null);

  const copy = (id: string, command: string | undefined) => void navigator.clipboard.writeText(command ?? '').then(() => (copied = id));
</script>

{#each home.held as text, at (at)}
  <p class="held" data-testid="home-held">{text}</p>
{/each}
{#if product.flow}
  <ProductAsks onconnect={() => talk.maker()?.connect()} />
{:else if home.asking === Asking.Which}
  <div class="picks" data-testid="home-which">
    {#each home.steps as step (step.arg)}<button type="button" class="pick" onclick={() => talk.run(step)}><span class="name">{step.label}</span></button>{/each}
  </div>
{:else if home.asking === Asking.Agent}
  <div class="picks" data-testid="home-agents">
    {#each home.view?.agents ?? [] as agent (agent.id)}
      <button type="button" class="pick" onclick={() => talk.choose(agent)}><AgentLogo id={agent.id} label={agent.label} /><span class="name">{agent.label}</span><span class="action">use</span></button>
    {/each}
    <button type="button" class="pick" onclick={() => talk.choose(CREDITS)}><AgentLogo id={CREDITS.id} label={CREDITS.label} /><span class="name">{CREDITS.label}</span><span class="action">{home.view?.email ? 'use' : 'sign in'}</span></button>
    <button type="button" class="pick" onclick={talk.install}><Plus size={18} /><span class="name">more</span></button>
  </div>
{:else if home.asking === Asking.Install}
  <div class="picks" data-testid="home-install">
    {#each home.view?.moreAgents ?? [] as agent (agent.id)}
      <div class="pick"><AgentLogo id={agent.id} label={agent.label} /><span class="words"><span class="name">{agent.label}</span><code title={agent.install}>{agent.install}</code></span><button type="button" class="action" aria-label="Copy the {agent.label} install command" onclick={() => copy(agent.id, agent.install)}>{copied === agent.id ? 'copied' : 'copy'}</button></div>
    {/each}
  </div>
{/if}

<style>
  .held {
    align-self: flex-end;
    max-width: 90%;
    margin: 0;
    padding: var(--sh-bubble);
    border-radius: var(--sh-r-card);
    background: var(--ui-input);
    font-size: var(--sh-chat);
    line-height: var(--sh-chat-line);
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  .picks {
    display: grid;
    flex: none;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
    gap: 6px;
    width: 100%;
  }

  .pick {
    display: flex;
    align-items: center;
    gap: 10px;
    box-sizing: border-box;
    min-width: 0;
    min-height: 48px;
    padding: 8px 12px;
    border: 0;
    border-radius: 14px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    text-align: left;
  }

  button {
    cursor: pointer;
  }

  button.pick:hover {
    background: var(--ui-input-hover);
  }

  .words {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .name {
    flex: 1;
    min-width: 0;
    font-weight: 500;
  }

  code {
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
    user-select: all;
  }

  .action {
    display: grid;
    box-sizing: border-box;
    flex: none;
    place-items: center;
    min-height: 28px;
    padding: 4px 12px;
    border: 0;
    border-radius: 999px;
    background: var(--ui-input-hover);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
  }
</style>
