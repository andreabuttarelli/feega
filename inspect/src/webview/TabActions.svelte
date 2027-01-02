<script lang="ts">
  import type { Snippet } from 'svelte';

  import { presence } from './header-presence.svelte';
  import PeerAvatars from './PeerAvatars.svelte';
  import { Piece } from './shell-plan';

  let { pieces, share, publish, here = true }: { pieces: Piece[]; share: Snippet; publish?: Snippet; here?: boolean } = $props();
</script>

<div class="actions" data-testid="tab-actions">
  {#if here && pieces.includes(Piece.Share) && presence.peers.length && presence.me && presence.jump}<PeerAvatars peers={presence.peers} me={presence.me} onjump={presence.jump} />{/if}
  {#each pieces as id (id)}
    {#if id === Piece.Share}{@render share()}{:else if id === Piece.Publish && publish && here}{@render publish()}{/if}
  {/each}
</div>

<style>
  .actions {
    display: flex;
    align-items: center;
    flex: 1;
    justify-content: flex-end;
    gap: 6px;
    margin-right: 8px;
    -webkit-app-region: no-drag;
  }

  :global(.shell-bar) .actions {
    flex: none;
    margin-left: 12px;
    margin-right: 0;
  }

  :global([data-testid='bar-items']) ~ .actions {
    flex: none;
  }

  .actions :global(.avatars) {
    --topbar-control-h: var(--bar-control-h, var(--sh-h28));
    --avatar-over: 3px;
    --ui-panel: var(--sh-bg);
    margin-right: 6px;
  }

  .actions :global(.review-trigger),
  .actions :global(.publish-trigger) {
    height: var(--bar-control-h, var(--sh-h32));
    padding: 0 14px;
    border: 0;
    border-radius: 16px;
    font: inherit;
    font-size: var(--sh-t14);
    text-transform: lowercase;
    cursor: pointer;
  }

  .actions :global(.review-trigger),
  :global(.shell-bar button.bar-pill) {
    height: var(--bar-control-h);
    padding: 0 14px;
    border: 0;
    border-radius: 16px;
    font: inherit;
    font-size: var(--sh-t14);
    text-transform: lowercase;
    cursor: pointer;
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .actions :global(.review-trigger:hover),
  :global(.shell-bar button.bar-pill:hover),
  :global(.shell-bar button.bar-pill[data-state='open']),
  :global(.shell-bar button.bar-pill[aria-expanded='true']) {
    background: var(--ui-input-hover);
  }

  .actions :global(.publish-trigger) {
    background: var(--ui-orange);
    color: #fff;
  }

  .actions :global(.publish-trigger:hover) {
    filter: brightness(1.1);
  }

  .actions :global(.panel),
  :global(body:has(.chat-layout) .review-popover) {
    border-radius: var(--sh-r-menu);
    padding: 16px;
    background: var(--sh-card);
    box-shadow: var(--sh-shadow);
  }

  .actions :global(.panel .primary),
  :global(body:has(.chat-layout) .review-popover .primary) {
    height: var(--sh-h44);
    border-radius: var(--sh-r-card);
    background: var(--ui-orange);
    color: #fff;
  }

  :global(body:has(.chat-layout) .review-popover .secondary) {
    border-radius: var(--sh-r-card);
  }
</style>
