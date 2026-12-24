<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import AgentAvatar from './AgentAvatar.svelte';
  import PersonFace from './PersonFace.svelte';
  import { Badge } from './agent-badge';
  import { Doer, type Folder } from './who-working';
  import { Face, column, showFace } from './chat-registry.svelte';
  import { count, start } from './swipes/swipe-deck.svelte';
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
  <button type="button" class="toggle" data-testid="face-toggle" aria-pressed={column.face === Face.Controls} onclick={() => showFace(column.face === Face.Controls ? Face.Chat : Face.Controls)}>{column.face === Face.Controls ? 'chat' : 'controls'}</button>
  {#if count() > 1}<button type="button" class="waiting" data-testid="swipes-count" aria-label="{count()} waiting" onclick={() => showFace(Face.Swipes)}>{count()}</button>{/if}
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
          <span class="unknown" aria-hidden="true">?</span>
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

  .toggle {
    margin-left: 14px;
    padding: 6px 14px;
    border: 0;
    border-radius: 999px;
    background: #1c1c1c;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 14px;
    cursor: pointer;
  }

  .toggle:hover,
  .toggle[aria-pressed='true'] {
    background: #262626;
    color: var(--ui-text);
  }

  .waiting {
    margin-right: auto;
    margin-left: 10px;
    min-width: 28px;
    height: 28px;
    padding: 0 9px;
    border: 0;
    border-radius: 999px;
    background: #ff5100;
    color: #fff;
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }
</style>
