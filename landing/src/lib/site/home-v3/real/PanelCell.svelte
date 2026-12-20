<script lang="ts">
  import { onMount, tick, type Component } from 'svelte';
  import Ui from './Ui.svelte';
  import { Scene } from './chat-demo.svelte';

  let { scene, height, title = 'Designer', seed = 'feega' }: { scene: Scene; height: number; title?: string; seed?: string } = $props();

  const OPEN_TOOL = 'details[data-testid="ai-tool"]:has(.tool-title)';

  let Panel = $state.raw<Component<any> | null>(null);
  let props = $state.raw<Record<string, unknown>>({});
  let root: HTMLElement | undefined = $state();

  async function settle() {
    await tick();
    const { attachDemoFiles } = await import('./attach-demo');

    if (scene === Scene.Attach) {
      await attachDemoFiles(root!);
    }

    if (scene === Scene.Edit) {
      root!.querySelectorAll<HTMLDetailsElement>(OPEN_TOOL).forEach((tool) => {
        tool.open = tool.querySelector('.diff') !== null || tool.textContent?.includes('Edit') === true;
      });
    }
  }

  const THREAD = '[data-testid="ai-thread"]';

  let stop: () => void = () => undefined;

  function pinToBottom() {
    const thread = root?.querySelector<HTMLElement>(THREAD);
    if (!thread) {
      return () => undefined;
    }

    const watch = new MutationObserver(() => (thread.scrollTop = thread.scrollHeight));
    watch.observe(thread, { childList: true, subtree: true, attributes: true });
    thread.scrollTop = thread.scrollHeight;

    return () => watch.disconnect();
  }

  onMount(() => {
    mountPanel();

    return () => stop();
  });

  async function mountPanel() {
    const [{ demoChat, keepWorking }, panel] = await Promise.all([import('./chat-demo.svelte'), import('../../../../../../inspect/src/webview/AiPanel.svelte')]);
    const store = demoChat(scene);
    stop = scene === Scene.Background ? keepWorking(store) : () => undefined;
    props = { store, title, seed, slug: seed, context: null, tohost: () => undefined, capture: async () => null };
    Panel = panel.default;
    await settle();
    const unpin = pinToBottom();
    const keepWorkingStop = stop;
    stop = () => (keepWorkingStop(), unpin());
  }
</script>

<div class="slot {scene}" style:height="{height}px" bind:this={root}>
  <Ui>
    {#if Panel}
      <Panel {...props} />
    {/if}
  </Ui>
</div>

<style>
  .slot {
    display: grid;
    grid-template-rows: minmax(0, 1fr);
  }

  .slot :global([data-testid='ai-panel']) {
    height: 100%;
    padding-bottom: 12px;
  }

  .slot :global([data-testid='chat-footer']) {
    display: none;
  }

  .slot :global([data-testid='ai-thread']) {
    padding-bottom: 10px;
  }

  .slot.attach :global([data-testid='ai-thread']) {
    flex: 1;
    display: grid;
    place-items: center;
  }

  .slot.attach :global(.suggestions) {
    display: none;
  }
</style>
