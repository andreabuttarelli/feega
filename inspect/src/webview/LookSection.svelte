<script lang="ts">
  import PageMenu from './PageMenu.svelte';
  import type { ComponentProps } from 'svelte';

  let props: ComponentProps<typeof PageMenu> = $props();
</script>

<section class="look" data-testid="look-section">
  <span class="title">how it looks when</span>
  <PageMenu {...props} />
</section>

<style>
  .look {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 48px;
    padding: 0 14px;
    color: var(--ui-text);
    font-size: 16px;
  }

  .title {
    text-transform: lowercase;
  }
</style>
