<script lang="ts">
  import type { Present } from '../../../packages/share-protocol/src/frame';
  import { avatarsOf, type Avatar } from './avatars';

  let { peers, onjump }: { peers: Present[]; onjump: (selection: string) => void } = $props();

  const view = $derived(avatarsOf(peers));

  function pick(avatar: Avatar) {
    if (avatar.selection) {
      onjump(avatar.selection);
    }
  }
</script>

{#if view.shown.length}
  <div class="avatars" data-testid="peer-avatars">
    {#each view.shown as avatar (avatar.userId)}
      <button type="button" class="avatar" class:jump={!!avatar.selection} style={`--peer:${avatar.colour}`} data-tip={avatar.title} aria-label={avatar.title} data-testid="peer-avatar" onclick={() => pick(avatar)}>{avatar.initials}</button>
    {/each}
    {#if view.more}<span class="avatar more" data-testid="peer-more">+{view.more}</span>{/if}
  </div>
{/if}

<style>
  .avatars {
    display: flex;
    flex: none;
    align-items: center;
    padding-left: 6px;
  }

  .avatar {
    position: relative;
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    margin-left: -6px;
    padding: 0;
    border: 0;
    box-shadow: 0 0 0 2px var(--ui-panel);
    border-radius: 50%;
    background: var(--peer, var(--ui-input));
    color: #fff;
    font: inherit;
    font-size: 10px;
    font-weight: 600;
    cursor: default;
  }

  .avatar.jump {
    cursor: pointer;
  }

  .avatar.more {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .avatar[data-tip]:hover::after {
    content: attr(data-tip);
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    z-index: 10;
    padding: 4px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-text);
    color: var(--ui-panel);
    font-size: var(--ui-text-xs);
    font-weight: 500;
    white-space: nowrap;
    pointer-events: none;
  }
</style>
