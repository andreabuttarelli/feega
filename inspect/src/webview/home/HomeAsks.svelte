<script lang="ts">
  import AgentLogo from './AgentLogo.svelte';
  import { Asking, CREDITS, home, type HomeTalk } from './home.svelte';
  import ProductAsks from './product/ProductAsks.svelte';
  import { product } from './product/product.svelte';

  let { talk }: { talk: HomeTalk } = $props();
</script>

{#each home.held as text, at (at)}
  <p class="held" data-testid="home-held">{text}</p>
{/each}
{#if product.flow}
  <ProductAsks onconnect={() => talk.maker()?.connect()} />
{:else if home.asking === Asking.Which}
  <div class="rows" data-testid="home-which">
    {#each home.steps as step (step.arg)}<button type="button" onclick={() => talk.run(step)}>{step.label}</button>{/each}
  </div>
{:else if home.asking === Asking.Agent}
  <div class="rows" data-testid="home-agents">
    {#each home.view?.agents ?? [] as agent (agent.id)}<button type="button" onclick={() => talk.choose(agent)}><AgentLogo id={agent.id} label={agent.label} />{agent.label}</button>{/each}
    <button type="button" onclick={() => talk.choose(CREDITS)}><AgentLogo id={CREDITS.id} label={CREDITS.label} />{CREDITS.label}{#if !home.view?.email}<span class="hint">sign in</span>{/if}</button>
    {#if talk.can.agentSignIn}<button type="button" onclick={talk.install}><span class="plus">+</span>more</button>{/if}
  </div>
{:else if home.asking === Asking.Install}
  <div class="rows" data-testid="home-install">
    {#each home.view?.moreAgents ?? [] as agent (agent.id)}<p><AgentLogo id={agent.id} label={agent.label} />{agent.label}<span class="hint">{agent.install}</span></p>{/each}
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

  .rows {
    display: flex;
    flex-direction: column;
    font-size: var(--sh-t15);
  }

  .rows > * {
    display: flex;
    align-items: center;
    gap: 12px;
    height: var(--sh-h40);
    margin: 0;
    padding: 0 12px;
    border: 0;
    border-radius: var(--sh-r-row-l);
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
  }

  button {
    cursor: pointer;
  }

  button:hover {
    background: var(--sh-card);
  }

  .hint {
    margin-left: auto;
    color: var(--ui-text-3);
    font-size: var(--sh-t13);
  }

  .plus {
    width: 18px;
    text-align: center;
  }
</style>
