<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import AgentAvatar from './AgentAvatar.svelte';
  import PersonFace from './PersonFace.svelte';
  import { Badge } from './agent-badge';
  import { Doer, type Folder } from './who-working';
  import { Face, showFace } from './chat-registry.svelte';
  import Layers from '@lucide/svelte/icons/layers';
  import { count, start, toggle, ui } from './swipes/swipe-deck.svelte';
  import { onMount } from 'svelte';

  type Props = { project: string; folders: Folder[]; account: string };

  const FEEGO_PROVIDER = 'feega';
  const FACES_SHOWN = 2;
  const WHO: Record<Doer, (name: string) => string> = {
    [Doer.Feego]: () => 'Feego',
    [Doer.You]: () => 'You',
    [Doer.Agent]: (name) => name,
    [Doer.Outside]: () => 'Someone'
  };

  let { project, folders, account }: Props = $props();
  let open = $state(false);
  onMount(start);

  const working = $derived(folders.filter((folder) => folder.doing !== null));
  const faces = $derived(working.slice(0, FACES_SHOWN));
</script>

<header class="head" data-testid="chat-header">
  <h1>{project}<ChevronDown size={18} /></h1>
  {#if count() > 0}<button type="button" class="stack" class:on={ui.open} aria-pressed={ui.open} aria-label="{count()} waiting for you" data-testid="swipes-count" onclick={toggle}><Layers size={17} />{count()}{#if ui.dot}<i class="dot" data-testid="swipes-dot"></i>{/if}</button>{/if}
  {#if working.length}
    <button type="button" class="faces" aria-label="Who is working" aria-expanded={open} data-testid="who-faces" onclick={() => (open = !open)}>
      {#each faces as folder (folder.key)}
        {@const doing = folder.doing!}
        {#if doing.worker === Doer.Feego}
          <AgentAvatar seed="designer" provider={FEEGO_PROVIDER} label="Feego" size={28} badge={Badge.Hidden} still />
        {:else if doing.worker === Doer.You}
          <PersonFace name={account} />
        {:else if doing.worker === Doer.Agent}
          <PersonFace name={doing.name} />
        {:else}
          <PersonFace name={account} />
        {/if}
      {/each}
    </button>
  {/if}
  {#if open && working.length}
    <div class="pop" data-testid="who-pop">
      {#each working as folder (folder.key)}
        {@const doing = folder.doing!}
        <p><b>{WHO[doing.worker](doing.name)}</b> {doing.what} in {folder.title ?? folder.label}</p>
      {/each}
    </div>
  {/if}
</header>

<style>
  .head {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18px 20px 6px 22px;
  }

  h1 {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    font-size: 34px;
    font-weight: 500;
    letter-spacing: -0.045em;
    color: var(--ui-text);
  }

  .faces {
    display: flex;
    padding: 6px 8px;
    border: 0;
    border-radius: 22px;
    background: #1c1c1c;
    cursor: pointer;
  }

  .faces > :global(*) + :global(*) {
    margin-left: -8px;
  }

  .unknown {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: #444;
    color: #fff;
    font-size: 13px;
  }

  .pop {
    position: absolute;
    z-index: 5;
    top: 72px;
    right: 20px;
    left: 20px;
    padding: 10px 14px;
    border-radius: 22px;
    background: #1c1c1c;
    box-shadow: 0 20px 60px rgb(0 0 0 / 0.6);
  }

  .pop p {
    margin: 6px 0;
    font-size: 15px;
    color: var(--ui-text-2);
  }

  .pop b {
    color: var(--ui-text);
    font-weight: 600;
  }

  .stack {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    margin-right: 8px;
    margin-left: auto;
    padding: 0 12px;
    border: 0;
    border-radius: 999px;
    background: #1c1c1c;
    color: var(--ui-text);
    font: inherit;
    font-size: 14px;
    cursor: pointer;
  }

  .stack.on {
    background: #ff5100;
    color: #fff;
  }

  .dot {
    position: absolute;
    top: -2px;
    right: -2px;
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: #ff5100;
    box-shadow: 0 0 0 2px #141414;
  }
</style>
