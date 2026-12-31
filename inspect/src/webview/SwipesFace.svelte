<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte';
  import X from '@lucide/svelte/icons/x';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import { Decision, KeyAct, StageAct, pullOf, stageAct } from '../../../packages/swipe-model/src';
    import { ToHost } from '../messages';
  import AgentAvatar from './AgentAvatar.svelte';
  import { ai } from './ai-state.svelte';
  import { nameOf, shownDefName } from './chat-face';
  import { FEEGO_FACE_SEED } from './look-book.svelte';
  import { Badge } from './agent-badge';
  import { toHost } from './host';
  import CardBody from './swipes/CardBody.svelte';
  import StageGround from './swipes/StageGround.svelte';
  import { Shape, wordsOf } from './swipes/card-words';
  import { canUndo, close, confirm, current, decide, facts, failure, neverAgain, progress, proposalOf, shapeOf, start, undo, unsure, upNext, wantPictures } from './swipes/swipe-deck.svelte';
  import type { FaceProps } from './chat-registry.svelte';

  let { def, store }: FaceProps = $props();

  const FEEGO_PROVIDER = 'feega';
  const TILT = 0.04;

  let dx = $state(0);
  let dy = $state(0);
  let dragging = $state(false);
  let showingBefore = $state(false);
  let held = $state(false);
  let details = $state(false);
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
      details = false;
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
    const editing = target?.matches('input, textarea, [contenteditable="true"]') ?? false;
    const onButton = target?.matches('button') && (event.key === 'Enter' || event.key === ' ');
    const act = stageAct({ key: event.key, meta: event.metaKey, ctrl: event.ctrlKey, alt: event.altKey, editing }, { asking: unsure() });
    if (act === null || onButton) {
      return;
    }
    event.preventDefault();
    if (act === Decision.Yes || act === Decision.No) {
      choose(act);
    } else if (act === KeyAct.Undo) {
      void undo();
    } else if (act === StageAct.HoldNow) {
      held = true;
    } else if (act === StageAct.Details) {
      details = !details;
    } else if (act === StageAct.Confirm) {
      confirm();
    } else if (act === StageAct.Close) {
      close();
    }
  }

  function keepKeys(event: MouseEvent) {
    if ((event.target as HTMLElement).closest('button')) {
      event.preventDefault();
    }
  }

  function keyup(event: KeyboardEvent) {
    if (event.key === ' ') {
      held = false;
    }
  }

  function down(event: PointerEvent) {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button, .details')) {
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

<svelte:window onkeydown={key} onkeyup={keyup} />

<div class="face" data-testid="face-swipes" onmousedown={keepKeys} aria-label="Swipes with {(store?.chat && nameOf(ai.chats, store.chat)) || shownDefName(def)}">
  <StageGround project={facts.project} x={dx} />
  <header>
    <button type="button" class="back" data-testid="swipes-back" onclick={close}>close</button>
    {#if top}<span class="count" data-testid="swipes-progress">{total.done + 1} of {total.total}</span>{/if}
    {#if canUndo()}<button type="button" class="undo" data-testid="swipes-undo" aria-label="Undo" onclick={() => undo()}><Undo2 size={16} />undo</button>{/if}
  </header>

  {#if top}
    <div class="stage" role="presentation" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}>
      {#each [...behind].reverse() as card, index (card.id)}
        <div class="peek" style:--depth={behind.length - index} data-card={card.id} aria-hidden="true"></div>
      {/each}
      {#key top.id}
        <article class="card" class:dragged={dragging} style:transform="translate3d({pull.x}px, {pull.y}px, 0) rotate({pull.x * TILT}deg)" data-testid="swipe-card">
          <CardBody card={top} big {held} bind:details />
          {#if failure()}<p class="warn" role="alert" data-testid="swipe-failure">{failure()}</p>{/if}
          {#if proposal && words?.shape === Shape.Change}
            <button type="button" class="hold" class:on={showingBefore} data-testid="swipes-hold" onpointerdown={() => hold(true)} onpointerup={() => hold(false)} onpointerleave={() => showingBefore && hold(false)}>hold to see before on the page</button>
          {/if}
          <div class="foot">
            <div class="actions">
              <button type="button" class="no" aria-label="Refuse" data-testid="swipes-no" onclick={() => choose(Decision.No)}><X size={14} /></button>
              <button type="button" class="yes" data-testid="swipes-yes" onclick={() => (unsure() ? confirm() : choose(Decision.Yes))}>{unsure() ? 'sure? ' : ''}{words?.yes}</button>
              <button type="button" class="feego" aria-label="Talk to your agent about this" data-testid="swipes-talk" onclick={talk}>
                <AgentAvatar seed={FEEGO_FACE_SEED} provider={FEEGO_PROVIDER} label="Agent" size={28} badge={Badge.Hidden} />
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
    position: relative;
    display: flex;
    flex: 1 1 var(--room, 0px);
    flex-direction: column;
    box-sizing: border-box;
    min-height: 0;
    padding: 0 16px 16px;
    border-radius: inherit;
    color: #fff;
    isolation: isolate;
    user-select: none;
  }

  .face > :global(.ground) {
    z-index: -1;
  }

  header {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 0;
    font-size: 13px;
  }

  .count {
    margin-right: auto;
    color: #cccccc;
  }

  .back,
  .undo {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: 999px;
    background: rgb(8 8 8 / 0.72);
    color: #fff;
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
    inset: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: min(100%, 1040px);
    margin: 0 auto;
    padding: 4px 0;
    overflow: hidden;
    transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .card.dragged {
    transition: none;
  }

  .peek {
    position: absolute;
    top: calc(var(--depth) * -6px);
    right: calc(max((100% - 1040px) / 2, 0px) + var(--depth) * 16px);
    left: calc(max((100% - 1040px) / 2, 0px) + var(--depth) * 16px);
    height: calc(var(--depth) * 6px);
    border-radius: 24px 24px 0 0;
    background: rgb(8 8 8 / 0.45);
    pointer-events: none;
  }

  .warn {
    margin: 0;
    color: #ff8a57;
    font-size: 13px;
  }

  .hold {
    align-self: flex-start;
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: 999px;
    background: rgb(8 8 8 / 0.72);
    color: #cccccc;
    font: inherit;
    font-size: 13px;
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
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
  }

  .never:hover {
    color: #f1efe9;
  }

  .no,
  .yes,
  .feego {
    height: 28px;
    border: 0;
    border-radius: 999px;
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }

  .no {
    display: grid;
    width: 28px;
    place-items: center;
    padding: 0;
    background: rgb(8 8 8 / 0.72);
    color: #fff;
  }

  .yes {
    flex: 1;
    padding: 0 18px;
    background: #ff5100;
    color: #fff;
  }

  .feego {
    display: grid;
    width: 28px;
    place-items: center;
    padding: 0;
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
