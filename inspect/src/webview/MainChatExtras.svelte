<script lang="ts">
  import type { Snippet } from 'svelte';
  import InboxIcon from '@lucide/svelte/icons/inbox';
  import type { Folder } from './who-working';
  import { report } from './desk-state.svelte';
  import { inboxCount } from './inbox-entries.svelte';
  import { openInbox } from './swipe-state.svelte';
  import { presence } from './header-presence.svelte';

  let { folders, inbox = false, update, between }: { folders: Folder[]; inbox?: boolean; update?: Snippet; between?: Snippet } = $props();

  const working = $derived(folders.filter((folder) => folder.doing !== null));

  $effect(() => report({ working: working.length > 0 }));
</script>

<div class="extras">
  {#if presence.viewOnly}<span class="view-only" data-testid="header-view-only">view only</span>{/if}
  {@render between?.()}
  {@render update?.()}
  {#if inbox}<button type="button" class="stack" aria-label={inboxCount() > 0 ? `Inbox, ${inboxCount()} waiting` : 'Inbox'} data-testid="header-inbox" onclick={() => openInbox()}><InboxIcon size={15} />{#if inboxCount() > 0}{inboxCount()}{/if}</button>{/if}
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
</style>
