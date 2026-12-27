<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { INTERACTIVE_HEIGHT } from '../host/data/interactive-limits';
  import { FrameCall, frameDoc, parseFrameCall } from './interactive-frame';
  import { interactiveTokens } from './interactive-tokens';

  type Props = {
    card: { key: string; title: string; html: string; css?: string; js?: string; height?: number; data: Record<string, unknown[]>; errors: Record<string, string> };
    saved: unknown;
    onstate: (value: unknown) => void;
    onask: (text: string) => void;
    onopen: (kind: string, id: string) => void;
  };

  let { card, saved, onstate, onask, onopen }: Props = $props();

  const FRAME_ID_CHARS = 8;
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, FRAME_ID_CHARS);
  const DEFAULT_HEIGHT = 200;

  let host = $state<HTMLElement>();
  let frame = $state<HTMLIFrameElement>();
  let tokens = $state<Record<string, string>>(interactiveTokens(() => ''));
  let height = $state(untrack(() => card.height ?? DEFAULT_HEIGHT));

  const pageNonce = () => (document.querySelector('script[nonce]') as HTMLScriptElement | null)?.nonce || undefined;

  const doc = $derived(frameDoc({ html: card.html, css: card.css, js: card.js, data: card.data, state: untrack(() => saved), tokens, id, nonce: pageNonce() }));
  const problems = $derived(Object.entries(card.errors));

  const readTokens = () => host && (tokens = interactiveTokens((name) => getComputedStyle(host!).getPropertyValue(name)));

  onMount(() => {
    readTokens();
    const watch = new MutationObserver(readTokens);
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-skin', 'style'] });
    watch.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
    const scheme = matchMedia('(prefers-color-scheme: dark)');
    scheme.addEventListener('change', readTokens);

    return () => {
      watch.disconnect();
      scheme.removeEventListener('change', readTokens);
    };
  });

  const CALLS: Record<FrameCall, (message: never) => void> = {
    [FrameCall.State]: (message: { value: unknown }) => onstate(message.value),
    [FrameCall.Ask]: (message: { text: string }) => onask(message.text),
    [FrameCall.Open]: (message: { kind: string; id: string }) => onopen(message.kind, message.id),
    [FrameCall.Resize]: (message: { height: number }) => (height = Math.min(INTERACTIVE_HEIGHT.max, Math.max(card.height ?? INTERACTIVE_HEIGHT.min, message.height)))
  };

  function heard(event: MessageEvent) {
    if (!frame || event.source !== frame.contentWindow) {
      return;
    }
    const message = parseFrameCall(event.data, id);
    message && CALLS[message.call](message as never);
  }
</script>

<svelte:window onmessage={heard} />

<div class="interactive" bind:this={host} data-testid="interactive-card">
  {#each problems as [name, problem] (name)}
    <p class="problem" role="status" data-testid="interactive-problem">{name}: {problem}</p>
  {/each}
  <iframe bind:this={frame} title={card.title || 'Interactive card'} sandbox="allow-scripts" srcdoc={doc} style:height={`${height}px`} data-testid="interactive-frame"></iframe>
</div>

<style>
  .interactive {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  iframe {
    width: 100%;
    border: 0;
    background: transparent;
    color-scheme: normal;
  }

  .problem {
    margin: 0;
    color: var(--ui-red, #ff453a);
    font-size: var(--ui-text-sm, 12px);
  }
</style>
