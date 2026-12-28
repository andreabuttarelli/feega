<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte';
  import X from '@lucide/svelte/icons/x';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import { Decision, pullOf } from '../../../packages/swipe-model/src';
    import { ToHost } from '../messages';
  import AgentAvatar from './AgentAvatar.svelte';
  import { Badge } from './agent-badge';
  import { toHost } from './host';
  import CardBody from './swipes/CardBody.svelte';
  import { Shape, wordsOf } from './swipes/card-words';
  import { canUndo, close, confirm, current, decide, facts, failure, neverAgain, progress, proposalOf, shapeOf, start, undo, unsure, upNext, wantPictures } from './swipes/swipe-deck.svelte';
  import type { FaceProps } from './chat-registry.svelte';

  let { def }: FaceProps = $props();

  const FEEGO_PROVIDER = 'feega';
  const TILT = 0.04;
  const KEY_DECISION: Record<string, Decision> = { ArrowRight: Decision.Yes, ArrowLeft: Decision.No };

  let dx = $state(0);
  let dy = $state(0);
  let dragging = $state(false);
  let showingBefore = $state(false);
  let origin = { x: 0, y: 0 };

  const top = $derived(current());
  const behind = $derived(upNext().slice(0, 2));
  const pull = $derived(pullOf(dx, dy));
  const proposal = $derived(top ? proposalOf(top) : null);
  const words = $derived(top ? wordsOf(top, shapeOf(top)) : null);
  const total = $derived(progress());

  onMount(start);

  const topId = $derived(top?.id ?? null);
  const variantId = $derived(proposal?.variant ?? null);

  $effect(() => {
    if (topId === null) {
      return;
    }
    void variantId;
    untrack(() => {
      top && wantPictures(top);
      proposal && facts.open(proposal);
      showingBefore = false;
    });
  });

  onDestroy(() => facts.leave());

  function hold(on: boolean) {
    showingBefore = on;
    if (!proposal) {
      return;
    }
    on ? toHost({ kind: ToHost.PageVariantUse, id: null }) : facts.open(proposal);
  }

  function choose(decision: Decision) {
    dx = 0;
    dy = 0;
    decide(decision);
  }

  function key(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (target?.matches('input, textarea, [contenteditable="true"]')) {
      return;
    }
    const decision = KEY_DECISION[event.key];
    if (decision) {
      event.preventDefault();
      choose(decision);
    }
    if (event.key === 'z' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void undo();
    }
  }

  function down(event: PointerEvent) {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button')) {
      return;
    }
    dragging = true;
    origin = { x: event.clientX, y: event.clientY };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent) {
    if (dragging) {
      dx = event.clientX - origin.x;
      dy = event.clientY - origin.y;
    }
  }

  function up() {
    if (!dragging) {
      return;
    }
    dragging = false;
    const decision = pull.decision;
    if (decision === Decision.Yes || decision === Decision.No) {
      choose(decision);
      return;
    }
    dx = 0;
    dy = 0;
  }

  function talk() {
    if (!top) {
      return;
    }
    close();
    facts.talk(top);
  }
</script>

<svelte:window onkeydown={key} />

<div class="face" data-testid="face-swipes" aria-label="Swipes with {def.name}">
  <header>
    <button type="button" class="back" data-testid="swipes-back" onclick={close}>close</button>
    {#if top}<span class="count" data-testid="swipes-progress">{total.done + 1} of {total.total}</span>{/if}
    {#if canUndo()}<button type="button" class="undo" data-testid="swipes-undo" aria-label="Undo" onclick={() => undo()}><Undo2 size={16} />undo</button>{/if}
  </header>

  {#if top}
    <div class="stage" role="presentation" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}>
      {#each [...behind].reverse() as card, index (card.id)}
        <div class="card peek" style:--depth={behind.length - index} aria-hidden="true"><h3>{wordsOf(card).title}</h3></div>
      {/each}
      {#key top.id}
        <article class="card" class:dragged={dragging} style:transform="translate3d({pull.x}px, {pull.y}px, 0) rotate({pull.x * TILT}deg)" data-testid="swipe-card">
          <CardBody card={top} big />
          {#if failure()}<p class="warn" role="alert" data-testid="swipe-failure">{failure()}</p>{/if}
          {#if proposal && words?.shape === Shape.Change}
            <button type="button" class="hold" class:on={showingBefore} data-testid="swipes-hold" onpointerdown={() => hold(true)} onpointerup={() => hold(false)} onpointerleave={() => showingBefore && hold(false)}>hold to see before on the page</button>
          {/if}
          <div class="foot">
            <div class="actions">
              <button type="button" class="no" aria-label="Refuse" data-testid="swipes-no" onclick={() => choose(Decision.No)}><X size={16} /></button>
              <button type="button" class="yes" data-testid="swipes-yes" onclick={() => (unsure() ? confirm() : choose(Decision.Yes))}>{unsure() ? 'sure? ' : ''}{words?.yes}</button>
              <button type="button" class="feego" aria-label="Talk to Feego about this" data-testid="swipes-talk" onclick={talk}>
                <AgentAvatar seed="designer" provider={FEEGO_PROVIDER} label="Feego" size={44} badge={Badge.Hidden} still />
              </button>
            </div>
            <button type="button" class="never" data-testid="swipes-never" onclick={neverAgain}>Don't suggest this again</button>
          </div>
        </article>
      {/key}
    </div>
  {:else}
    <div class="end" data-testid="swipes-end">
      <h3>that is all</h3>
      <button type="button" class="yes" data-testid="swipes-done" onclick={close}>close</button>
    </div>
  {/if}
</div>

<style>
  .face {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    padding: 0 18px 18px;
    color: #f1efe9;
    user-select: none;
  }

  header {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 0 14px;
    font-size: var(--sh-t14);
  }

  .count {
    margin-right: auto;
    color: #b9b4aa;
  }

  .back,
  .undo {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 6px 12px;
    border: 0;
    border-radius: 999px;
    background: #1f1f1f;
    color: #f1efe9;
    font: inherit;
    cursor: pointer;
  }

  .stage {
    position: relative;
    flex: 1;
    min-height: 0;
    touch-action: none;
    cursor: grab;
  }

  .card {
    position: absolute;
    inset: 0 0 28px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 20px;
    overflow: hidden;
    border-radius: 26px;
    background: var(--sh-card);
    box-shadow: 0 18px 50px rgb(0 0 0 / 0.5);
    transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .card.dragged {
    transition: none;
  }

  .peek {
    inset: 0 0 28px;
    background: #181818;
    opacity: 0.7;
    transform: translateY(calc(var(--depth) * 12px)) scale(calc(1 - var(--depth) * 0.04));
    pointer-events: none;
  }

  h3 {
    margin: 0;
    font-size: var(--sh-t34);
    font-weight: 500;
    letter-spacing: -0.05em;
    line-height: 1.04;
  }

  .why {
    margin: 0;
    color: #b9b4aa;
    font-size: var(--sh-t15);
  }

  .shots {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 8px;
    min-height: 0;
  }

  .shots :global(.shot) {
    height: auto;
    min-height: 0;
  }

  .warn {
    margin: 0;
    color: #ff8a57;
    font-size: var(--sh-t13);
  }

  .hold {
    align-self: flex-start;
    padding: 6px 12px;
    border: 0;
    border-radius: 999px;
    background: var(--sh-raised);
    color: #b9b4aa;
    font: inherit;
    font-size: var(--sh-t12);
    cursor: pointer;
  }

  .hold.on {
    background: #1f5eff;
    color: #fff;
  }

  .foot {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .never {
    align-self: flex-start;
    padding: 0 4px;
    border: 0;
    background: none;
    color: #9a968e;
    font: inherit;
    font-size: var(--sh-t12);
    font-weight: 500;
    cursor: pointer;
  }

  .never:hover {
    color: #f1efe9;
  }

  .no,
  .yes,
  .feego {
    height: var(--sh-h48);
    border: 0;
    border-radius: 999px;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .no {
    width: var(--sh-h48);
    background: var(--sh-raised);
    color: #f1efe9;
  }

  .yes {
    flex: 1;
    padding: 0 18px;
    background: var(--sh-warm);
    color: #fff;
  }

  .feego {
    display: grid;
    width: var(--sh-h48);
    place-items: center;
    background: transparent;
  }

  .end {
    display: grid;
    flex: 1;
    align-content: center;
    justify-items: center;
    gap: 18px;
  }

  .end .yes {
    flex: none;
  }
</style>
