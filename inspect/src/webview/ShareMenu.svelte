<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import { SHARE_ITEM_LABEL, ShareItem } from './share-menu';

  type Props = { items: ShareItem[]; onpick: (item: ShareItem) => void; anchor?: HTMLElement | null };

  let { items, onpick, anchor = $bindable(null) }: Props = $props();
</script>

{#if items.length}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger class="review-trigger" title="Share this app" data-testid="share-button" bind:ref={anchor}>Share</DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content class="dropdown-menu" sideOffset={8} align="end" onCloseAutoFocus={(event) => event.preventDefault()}>
        {#each items as item (item)}
          <DropdownMenu.Item class="dropdown-item" data-testid={`share-item-${item}`} onSelect={() => onpick(item)}>{SHARE_ITEM_LABEL[item]}</DropdownMenu.Item>
        {/each}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
{/if}
