<script lang="ts">
  import { plain } from './plain';
  import { PANE_PARAM, Says, type PaneState, type PaneWord } from './page-pane';
  import { paneSeen } from './page-pane.svelte';
  import type { Mode } from '../messages';
  import type { Tab } from './tab-bar';

  let { id, title, state: now, onfocus, ontab, ontool }: { id: string; title: string; state: PaneState; onfocus: () => void; ontab: (tab: Tab) => void; ontool: (mode: Mode) => void } = $props();

  const src = (() => {
    const at = new URL(location.href);
    at.searchParams.set(PANE_PARAM, id);

    return at.href;
  })();

  let frame = $state<HTMLIFrameElement | null>(null);
  let ready = $state(false);

  $effect(() => {
    ready && frame?.contentWindow?.postMessage({ says: Says.State, state: plain(now) }, location.origin);
  });

  $effect(() => () => void delete paneSeen.of[id]);

  const HEARD: { [Word in PaneWord['says']]: (word: Extract<PaneWord, { says: Word }>) => void } = {
    [Says.Ready]: () => (ready = true),
    [Says.Focus]: () => onfocus(),
    [Says.Tab]: ({ tab }) => ontab(tab),
    [Says.Tool]: ({ mode }) => ontool(mode),
    [Says.Seen]: ({ context, panel }) => (paneSeen.of[id] = { context, panel })
  };

  function heard(event: MessageEvent) {
    if (!frame || event.source !== frame.contentWindow || event.origin !== location.origin) {
      return;
    }
    (HEARD[event.data?.says as PaneWord['says']] as ((word: PaneWord) => void) | undefined)?.(event.data);
  }
</script>

<svelte:window onmessage={heard} />
<iframe class="page-pane" {src} {title} data-testid="page-pane" data-tab={id} bind:this={frame}></iframe>

<style>
  .page-pane {
    position: fixed;
    z-index: 26;
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
    background: none;
    clip-path: inset(100%);
  }
</style>
