<script lang="ts">
  import { onMount } from 'svelte';
  import { ToHost, ToView } from '../messages';
  import { fromHost, toHost } from './host';
  import { swipe } from './swipe-state.svelte';

  const POLL_MS = 10_000;

  onMount(() => {
    let alive = true;
    fromHost((message) => {
      if (alive && message.kind === ToView.Swipes) {
        swipe.cards = message.cards;
      }
    });
    const refresh = () => toHost({ kind: ToHost.SwipesList });
    refresh();
    const timer = setInterval(refresh, POLL_MS);

    return () => {
      alive = false;
      clearInterval(timer);
    };
  });
</script>
