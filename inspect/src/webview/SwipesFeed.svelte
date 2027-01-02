<script lang="ts">
  import { onMount } from 'svelte';
  import { ToHost, ToView } from '../messages';
  import { fromHost, toHost } from './host';
  import { bridge } from './desk-state.svelte';
  import type { InboxAsk } from './inbox-item';
  import { inboxAct, start } from './swipes/swipe-deck.svelte';
  import { swipe } from './swipe-state.svelte';

  const POLL_MS = 10_000;

  onMount(() => {
    let alive = true;
    start();
    bridge?.onInbox?.((ask) => inboxAct(JSON.parse(ask) as InboxAsk));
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
