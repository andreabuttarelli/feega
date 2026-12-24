<script lang="ts">
  import type { Snippet } from 'svelte';
  import { tabActions } from './tab-actions.svelte';

  let { share, publish }: { share: Snippet; publish: Snippet } = $props();

  $effect(() => {
    tabActions.share = share;
    tabActions.publish = publish;

    return () => {
      tabActions.share = null;
      tabActions.publish = null;
    };
  });
</script>
