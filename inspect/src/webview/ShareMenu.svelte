<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Share2 from '@lucide/svelte/icons/share-2';
  import ShareUp from '@lucide/svelte/icons/share';
  import { SHARE_ITEM_LABEL, ShareItem, ShareLook } from './share-menu';

  type Props = { items: ShareItem[]; onpick: (item: ShareItem) => void; anchor?: HTMLElement | null; look?: ShareLook; disabled?: boolean };

  const TRIGGER_CLASS: Record<ShareLook, string> = { [ShareLook.Label]: 'review-trigger', [ShareLook.Icon]: 'rail-share', [ShareLook.Round]: 'phone-share' };

  let { items, onpick, anchor = $bindable(null), look = ShareLook.Label, disabled = false }: Props = $props();
</script>

{#if items.length}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger class={TRIGGER_CLASS[look]} title={look === ShareLook.Label ? "Share project" : undefined} aria-label="Share project" data-testid="share-button" {disabled} bind:ref={anchor}>{#if look === ShareLook.Icon}<Share2 size={16} />{:else if look === ShareLook.Round}<ShareUp size={22} />{:else}Share{/if}</DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content class="dropdown-menu" side={look === ShareLook.Icon ? 'right' : 'bottom'} sideOffset={8} align="end" onCloseAutoFocus={(event) => event.preventDefault()}>
        {#each items as item (item)}
          <DropdownMenu.Item class="dropdown-item" data-testid={`share-item-${item}`} onSelect={() => onpick(item)}>{SHARE_ITEM_LABEL[item]}</DropdownMenu.Item>
        {/each}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
{/if}

<style>
  :global(.phone-share) {
    display: grid;
    place-items: center;
    flex: none;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text);
  }

  :global(.rail-share) {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  :global(.rail-share:hover),
  :global(.rail-share[data-state='open']) {
    background: var(--ui-hover);
    color: var(--ui-text);
  }
</style>
