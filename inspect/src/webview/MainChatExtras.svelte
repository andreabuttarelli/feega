<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import Layers from '@lucide/svelte/icons/layers';
  import type { Folder } from './who-working';
  import { report } from './desk-state.svelte';
  import { count, start, toggle, ui } from './swipes/swipe-deck.svelte';
  import PeerAvatars from './PeerAvatars.svelte';
  import { presence } from './header-presence.svelte';

  let { folders, update, between }: { folders: Folder[]; update?: Snippet; between?: Snippet } = $props();
  onMount(start);

  const working = $derived(folders.filter((folder) => folder.doing !== null));

  $effect(() => report({ working: working.length > 0, waiting: count() }));
</script>

<div class="extras">
  {#if presence.viewOnly}<span class="view-only" data-testid="header-view-only">view only</span>{/if}
  {@render between?.()}
  {#if presence.peers.length && presence.me && presence.jump}<PeerAvatars peers={presence.peers} me={presence.me} onjump={presence.jump} />{/if}
  {@render update?.()}
  {#if count() > 0}<button type="button" class="stack" class:on={ui.dot} aria-pressed={ui.open} aria-label="{count()} waiting for you" data-testid="swipes-count" onclick={toggle}><Layers size={15} />{count()}{#if ui.dot}<i class="dot" data-testid="swipes-dot"></i>{/if}</button>{/if}
</div>

<style>
  .extras {
    display: contents;
  }

  .extras > :global(:not(.grow)) {
    flex-shrink: 0;
    -webkit-app-region: no-drag;
  }

  .view-only {
    margin-left: 10px;
    color: var(--ui-text-3);
    font-size: 14px;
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

  .extras > :global(.avatars) {
    --topbar-control-h: min(var(--sh-stack), var(--sh-h28));
    --avatar-text: 9px;
    --avatar-over: 4px;
  }
</style>
