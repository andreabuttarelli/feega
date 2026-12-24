<script lang="ts">
  import DesignLogos from './DesignLogos.svelte';
  import { bring } from './design-bring.svelte';
  import type { DesignLink } from './design-link';
  import { SOURCE_LABEL } from './import-sources';

  type Props = { link: DesignLink };

  let { link }: Props = $props();
</script>

<div class="card" data-testid="design-link-card">
  <DesignLogos source={link.source} size={22} />
  <span class="name"><b>{link.name}</b><small>{SOURCE_LABEL[link.source]}</small></span>
  <button type="button" class="go" data-testid="design-link-bring" onclick={() => bring.link(link)}>bring it in</button>
</div>

<style>
  .card {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 8px 16px;
    padding: 10px 12px;
    border-radius: var(--ui-radius-md, 14px);
    background: #1c1c1c;
  }

  .name {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  b {
    overflow: hidden;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  small {
    color: var(--ui-text-3);
  }

  .go {
    padding: 8px 14px;
    border: 0;
    border-radius: 999px;
    background: #ff5100;
    color: #fff;
    font: inherit;
    cursor: pointer;
  }
</style>
