<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import AgentAvatar from './AgentAvatar.svelte';
  import PersonFace from './PersonFace.svelte';
  import ProjectDropdown from './ProjectDropdown.svelte';
  import { Badge } from './agent-badge';
  import { Doer, type Folder } from './who-working';
    import { bridge, desk, report } from './desk-state.svelte';
  import { count, start } from './swipes/swipe-deck.svelte';
  import { onMount, type Snippet } from 'svelte';

  type Props = { project: string; folders: Folder[]; account: string; swipes?: Snippet };

  const FEEGO_PROVIDER = 'feega';
  const FACES_SHOWN = 2;
  const WHO: Record<Doer, (name: string) => string> = {
    [Doer.Feego]: () => 'Feego',
    [Doer.You]: () => 'You',
    [Doer.Agent]: (name) => name,
    [Doer.Outside]: () => 'Someone'
  };

  let { project, folders, account, swipes }: Props = $props();
  let open = $state(false);
  let menu = $state(false);
  onMount(start);

  const working = $derived(folders.filter((folder) => folder.doing !== null));
  const faces = $derived(working.slice(0, FACES_SHOWN));

  $effect(() => report({ working: working.length > 0, waiting: count() }));

  function openMenu() {
    menu = !menu;
  }

  function shortcut(event: KeyboardEvent) {
    if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'o' && bridge) {
      event.preventDefault();
      menu = !menu;
    }
  }
</script>

<svelte:window onkeydown={shortcut} />

<header class="head" data-testid="chat-header">
  {#if bridge && desk.state}
    <button type="button" class="name" aria-haspopup="menu" aria-expanded={menu} title="Switch project (Shift+Cmd+O)" data-testid="project-name" onclick={openMenu}><span class="text">{project}</span><ChevronDown size={18} /></button>
  {:else}
    <h1 class="name plain" data-testid="project-name"><span class="text">{project}</span></h1>
  {/if}
  <span class="grow"></span>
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
  {@render swipes?.()}
  {#if open && working.length}
    <div class="pop" data-testid="who-pop">
      {#each working as folder (folder.key)}
        {@const doing = folder.doing!}
        <p><b>{WHO[doing.worker](doing.name)}</b> {doing.what} in {folder.title ?? folder.label}</p>
      {/each}
    </div>
  {/if}
  {#if menu && bridge && desk.state}
    <ProjectDropdown desk={bridge} snapshot={desk.state} working={working.length > 0} waiting={count()} onclose={() => (menu = false)} />
  {/if}
</header>

<style>
  .head {
    position: sticky;
    top: 0;
    display: flex;
    z-index: 6;
    flex: none;
    align-items: center;
    gap: 10px;
    height: 52px;
    min-height: 52px;
    box-sizing: border-box;
    padding: 0 14px 0 var(--head-left, 22px);
    background: var(--chat-surface);
    -webkit-app-region: drag;
  }

  .head > :global(*) {
    -webkit-app-region: no-drag;
  }

  .grow {
    flex: 1;
    align-self: stretch;
    min-width: 0;
    -webkit-app-region: drag;
  }

  .name {
    display: flex;
    flex: 0 1 auto;
    align-items: center;
    gap: 8px;
    min-width: 0;
    margin: 0;
    padding: 0 8px 0 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: 30px;
    font-weight: 500;
    letter-spacing: -0.045em;
    line-height: 1;
    text-transform: lowercase;
    cursor: pointer;
  }

  .name.plain {
    cursor: default;
  }

  .name .text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .name :global(svg) {
    flex: none;
    color: var(--ui-text-2);
  }

  .faces {
    display: flex;
    padding: 4px 8px;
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
    top: 56px;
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
</style>
