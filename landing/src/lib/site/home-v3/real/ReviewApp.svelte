<script lang="ts">
  import { onMount } from 'svelte';
  import Skin from './Skin.svelte';
  import { FACES, Face } from '../../../../../../inspect/src/webview/chat-registry.svelte';
  import { swipe } from '../../../../../../inspect/src/webview/swipe-state.svelte';
  import { count, decide } from '../../../../../../inspect/src/webview/swipes/swipe-deck.svelte';
  import { CardKind, Decision, single, type DeckCard } from '../../../../../../packages/swipe-model/src';

  const SwipesFace = FACES[Face.Swipes];
  const DESIGNER = { slug: 'feega', name: 'Designer', role: 'designer', provider: 'agent', instructions: '' };
  const NOOP = () => undefined;
  const SHARED = { context: null, tohost: NOOP, capture: async () => null };
  const START_MS = 1350;
  const PREVIEW_MS = 420;
  const SWIPE_MS = 520;
  const REFILL_MS = 2000;
  const VISIBLE = 0.45;
  const PAGE_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'z']);

  const PROPOSALS = [
    { id: 'download-cta', title: 'Move the download CTA above the fold', summary: 'Pin the primary macOS button to the first screen and auto-detect Apple Silicon.' },
    { id: 'changelog-guard', title: 'Guard empty release tags on changelog', summary: 'Handle missing tag metadata without throwing a 500 and render a fallback date.' },
    { id: 'pricing-cta', title: 'Raise contrast on the pro trial button', summary: 'Switch the outlined Pro CTA to a high-contrast solid pill matching the hero.' }
  ];

  let box: HTMLElement;
  let phase = $state<'rest' | 'preview' | 'leaving'>('rest');
  let touched = false;
  let round = 0;

  const deal = () => {
    round += 1;
    swipe.cards = PROPOSALS.map((one, at): DeckCard => single({ id: `${one.id}-${round}`, kind: CardKind.AgentWork, agent: 'designer', title: one.title, why: one.summary, at, groupKey: `${one.id}-${round}`, yesLabel: 'Apply', preview: { kind: CardKind.AgentWork, summary: one.summary, pages: [], files: 1, checks: null } }));
  };

  deal();

  $effect(() => {
    if (count() > 0) {
      return;
    }

    const timer = setTimeout(deal, REFILL_MS);

    return () => clearTimeout(timer);
  });

  const keepPageKeys = (event: KeyboardEvent) => {
    if (PAGE_KEYS.has(event.key) && !box.contains(event.target as Node)) {
      event.stopImmediatePropagation();
    }
  };

  onMount(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    let timers: ReturnType<typeof setTimeout>[] = [];
    const stop = () => {
      timers.forEach(clearTimeout);
      timers = [];
      phase = 'rest';
    };
    const later = (ms: number, run: () => void) => timers.push(setTimeout(run, ms));
    const demo = () => {
      later(START_MS, () => {
        phase = 'preview';
        later(PREVIEW_MS, () => {
          phase = 'leaving';
          later(SWIPE_MS, () => {
            touched = true;
            decide(Decision.Yes);
            phase = 'rest';
          });
        });
      });
    };
    const watch = new IntersectionObserver(
      ([entry]) => {
        stop();

        if (entry.isIntersecting && !touched) {
          demo();
        }
      },
      { threshold: VISIBLE }
    );
    const takeOver = () => {
      touched = true;
      stop();
    };

    box.addEventListener('pointerdown', takeOver);
    watch.observe(box);

    return () => {
      watch.disconnect();
      box.removeEventListener('pointerdown', takeOver);
      stop();
    };
  });
</script>

<svelte:window onkeydowncapture={keepPageKeys} />

<div class="deck {phase}" bind:this={box} aria-label="agent review cards">
  <Skin>
    <section class="chat-column">
      <SwipesFace def={DESIGNER} store={null} shared={SHARED} />
    </section>
  </Skin>
</div>

<style>
  .deck {
    width: min(380px, 100%);
    height: 380px;
    overflow: hidden;
    border-radius: 26px;
    box-shadow: 0 28px 72px rgba(0, 0, 0, 0.55);
  }

  .chat-column {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    background: var(--chat-surface);
  }

  .deck :global([data-testid='swipe-card']) {
    transition: transform 420ms cubic-bezier(0.16, 1, 0.3, 1), opacity 420ms;
  }

  .deck.preview :global([data-testid='swipe-card']) {
    transform: translate3d(38px, 0, 0) rotate(1.5deg) !important;
  }

  .deck.leaving :global([data-testid='swipe-card']) {
    opacity: 0;
    transform: translate3d(130%, 0, 0) rotate(6deg) !important;
  }
</style>
