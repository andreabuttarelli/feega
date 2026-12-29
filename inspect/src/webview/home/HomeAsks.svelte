<script lang="ts">
  import { untrack } from 'svelte';
  import AgentLogo from './AgentLogo.svelte';
  import { ActionId } from './intent';
  import { Asking, CREDITS, HELLO, Place, home, type HomeTalk } from './home.svelte';
  import ProductAsks from './product/ProductAsks.svelte';
  import { product } from './product/product.svelte';

  let { talk }: { talk: HomeTalk } = $props();

  const STARTS = [
    { action: ActionId.OpenFolder, label: 'Open a folder' },
    { action: ActionId.NewProduct, label: 'New project' },
    { action: ActionId.BringFigma, label: 'Bring in a Figma design' },
    { action: ActionId.BringPenpot, label: 'Bring in a Penpot design' }
  ];

  const starting = $derived(home.hello && !home.talked && home.place === Place.Home && home.asking === Asking.Nothing && !product.flow);

  $effect(() => {
    void home.view;
    untrack(() => talk.greet());
  });
</script>

{#each home.held as text, at (at)}
  <p class="held" data-testid="home-held">{text}</p>
{/each}
{#if starting}
  {#each HELLO as line (line)}<p class="hello">{line}</p>{/each}
  <div class="rows" data-testid="home-hello">
    {#each STARTS as { action, label } (action)}<button type="button" onclick={() => talk.run({ action, arg: '', label, follow: '' })}>{label}</button>{/each}
  </div>
{/if}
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
    <button type="button" onclick={talk.install}><span class="plus">+</span>more</button>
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

  .hello {
    margin: 0;
    font-size: var(--sh-chat);
    line-height: var(--sh-chat-line);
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
