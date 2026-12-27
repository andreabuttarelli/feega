<script lang="ts">
  import PixelFeego from '../PixelFeego.svelte';
  import ProjectDropdown from '../ProjectDropdown.svelte';
  import type { DeskBridge, DeskState } from '../project-menu';
  import type { HomeAgent, HomeRecent } from './home-bridge';

  const FEEGO_PX = 150;
  const SHOWN = 6;

  type Props = { projects: { desk: DeskBridge; snapshot: DeskState } | null; line: string; onfolder?: () => void; onproject?: () => void; recents: HomeRecent[]; choices: HomeAgent[]; onopen: (dir: string) => void; onchoose: (agent: HomeAgent) => void };

  let { projects, line, onfolder, onproject, recents, choices, onopen, onchoose }: Props = $props();
  let listed = $state(false);
</script>

<section class="home-start" aria-label="feega" data-testid="home-start">
  <PixelFeego width={FEEGO_PX} />
  {#if onfolder}
    <h1>design in any folder</h1>
    <p>an empty one, or the one with your app.</p>
    <div class="two">
      <button type="button" class="go" data-testid="home-open" onclick={onfolder}>open a folder</button>
      {#if onproject}<button type="button" data-testid="home-new" onclick={onproject}>new project</button>{/if}
    </div>
  {:else}
    <h1>{recents.length ? 'your projects' : 'where should I work?'}</h1>
    <div class="two">
      {#each recents.slice(0, SHOWN) as recent (recent.dir)}
        <button type="button" data-testid="home-stage-recent" onclick={() => onopen(recent.dir)}>{recent.name}</button>
      {:else}
        {#each choices as choice (choice.id)}
          <button type="button" class="go" data-testid="home-stage-choice" onclick={() => onchoose(choice)}>{choice.label}</button>
        {/each}
      {/each}
    </div>
  {/if}
  {#if projects}<button type="button" class="list" aria-haspopup="menu" aria-expanded={listed} data-testid="home-projects" onclick={() => (listed = true)}>your projects</button>{/if}
  {#if line}<p role="alert" data-testid="home-problem">{line}</p>{/if}
</section>
{#if listed && projects}<ProjectDropdown {...projects} onclose={() => (listed = false)} />{/if}

<style>
  .home-start {
    position: fixed;
    z-index: 20;
    inset: 12px var(--home-edge, 12px) var(--home-edge, 12px) var(--home-left, 12px);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
    padding: 24px;
    border-radius: 26px;
    background: radial-gradient(circle, color-mix(in srgb, var(--ui-text) 14%, transparent) 1px, transparent 1.5px) 0 0 / 24px 24px, var(--sh-stage);
    color: var(--ui-text);
    text-align: center;
  }

  h1 {
    margin: 0;
    font-size: clamp(36px, 5vw, 56px);
    font-weight: 600;
    letter-spacing: -0.03em;
    line-height: 1.05;
  }

  p {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--sh-t16);
  }

  .two {
    display: flex;
    gap: 8px;
    margin-top: 16px;
  }

  button {
    height: 36px;
    padding: 0 20px;
    border: 0;
    border-radius: 18px;
    background: var(--sh-raised);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t15);
    font-weight: 500;
    cursor: pointer;
  }

  button:hover {
    background: var(--sh-hover);
  }

  .go {
    background: var(--sh-warm);
    color: #fff;
  }

  .go:hover {
    background: var(--sh-warm-hover);
  }

  .list,
  .list:hover {
    background: none;
    color: var(--ui-text-2);
  }

  button:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }
</style>
