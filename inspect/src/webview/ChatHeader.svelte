<script lang="ts">
  import type { Snippet } from 'svelte';
  import AgentAvatar from './AgentAvatar.svelte';
  import PersonFace from './PersonFace.svelte';
  import { LogoPlace } from './logo-menu';
  import { Badge } from './agent-badge';
  import { Doer, type Folder } from './who-working';
  import { report } from './desk-state.svelte';
  import Layers from '@lucide/svelte/icons/layers';
  import { count, start, toggle, ui } from './swipes/swipe-deck.svelte';
  import { onMount } from 'svelte';
  import PeerAvatars from './PeerAvatars.svelte';
  import { presence } from './header-presence.svelte';

  type Props = { project: string; folders: Folder[]; account: string; logo?: Snippet<[LogoPlace]> };

  const FEEGO_PROVIDER = 'feega';
  const FACES_SHOWN = 2;
  const WHO: Record<Doer, (name: string) => string> = {
    [Doer.Feego]: () => 'Feego',
    [Doer.You]: () => 'You',
    [Doer.Agent]: (name) => name,
    [Doer.Outside]: () => 'Someone'
  };

  let { project, folders, account, logo }: Props = $props();
  let open = $state(false);
  onMount(start);

  const working = $derived(folders.filter((folder) => folder.doing !== null));
  const faces = $derived(working.slice(0, FACES_SHOWN));

  $effect(() => report({ working: working.length > 0, waiting: count() }));
</script>

<header class="head" data-testid="chat-header">
  {#if logo}<span class="mark-slot" data-testid="header-logo">{@render logo(LogoPlace.Header)}</span>{/if}
  <h1 class="name" data-testid="project-name">{project}</h1>
  {#if presence.viewOnly}<span class="view-only" data-testid="header-view-only">view only</span>{/if}
  {#if presence.peers.length && presence.me && presence.jump}<PeerAvatars peers={presence.peers} me={presence.me} onjump={presence.jump} />{/if}
  <span class="grow"></span>
  {#if working.length}
    <button type="button" class="faces" aria-label="Who is working" aria-expanded={open} data-testid="who-faces" onclick={() => (open = !open)}>
      {#each faces as folder (folder.key)}
        {@const doing = folder.doing!}
        {#if doing.worker === Doer.Feego}
          <AgentAvatar seed="designer" provider={FEEGO_PROVIDER} label="Feego" size={22} badge={Badge.Hidden} still />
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
  {#if count() > 0}<button type="button" class="stack" class:on={ui.dot} aria-pressed={ui.open} aria-label="{count()} waiting for you" data-testid="swipes-count" onclick={toggle}><Layers size={15} />{count()}{#if ui.dot}<i class="dot" data-testid="swipes-dot"></i>{/if}</button>{/if}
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
  .view-only {
    margin-left: 10px;
    color: var(--ui-text-3);
    font-size: 14px;
  }

  .head {
    position: sticky;
    top: 0;
    display: flex;
    z-index: 6;
    flex: none;
    align-items: center;
    gap: 10px;
    height: var(--sh-head);
    min-height: var(--sh-head);
    box-sizing: border-box;
    padding: 0 14px 0 var(--head-left, 22px);
    background: var(--chat-surface);
    -webkit-app-region: drag;
  }

  .head > :global(*) {
    -webkit-app-region: no-drag;
  }

  .mark-slot {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--sh-h32);
    height: var(--sh-h32);
  }

  .grow {
    flex: 1;
    align-self: stretch;
    min-width: 0;
    -webkit-app-region: drag;
  }

  .name {
    flex: 0 1 auto;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--sh-t15);
    font-weight: 500;
    line-height: 1.2;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .faces {
    display: flex;
    padding: 1px 4px;
    border: 0;
    border-radius: var(--sh-r-card);
    background: var(--sh-card);
    cursor: pointer;
  }

  .faces > :global(*) + :global(*) {
    margin-left: -8px;
  }

  .pop {
    position: absolute;
    z-index: 5;
    top: calc(var(--sh-head) + 4px);
    right: 20px;
    left: 20px;
    padding: 10px 14px;
    border-radius: var(--sh-r-card);
    background: var(--sh-card);
    box-shadow: 0 20px 60px rgb(0 0 0 / 0.6);
  }

  .pop p {
    margin: 6px 0;
    font-size: var(--sh-t15);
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
    height: var(--sh-stack);
    padding: 0 10px;
    border: 0;
    border-radius: 999px;
    background: var(--sh-card);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t13);
    cursor: pointer;
  }

  .stack.on {
    background: var(--sh-warm);
    color: #fff;
  }

  .dot {
    position: absolute;
    top: -2px;
    right: -2px;
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: var(--sh-warm);
    box-shadow: 0 0 0 2px var(--sh-panel);
  }
</style>
