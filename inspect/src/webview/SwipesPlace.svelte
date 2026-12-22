<script lang="ts">
  import { onMount } from 'svelte';
  import { CardKind, Deck, Decision, KeyAct, Step, actOfKey, allLabel, readyLine, type DeckCard, type DeckPort, type Outcome, type Settled } from '../../../packages/swipe-model/src';
  import { ToHost, ToView } from '../messages';
  import { fromHost, toHost } from './host';
  import { swipe } from './swipe-state.svelte';

  type Props = { onchange?: (card: DeckCard) => void };

  let { onchange = () => undefined }: Props = $props();

  const cards = $derived(swipe.cards);
  let deck = $state<Deck | null>(null);
  let version = $state(0);
  let counter = 0;
  const waiting = new Map<string, (out: Outcome) => void>();

  const asked = (message: (rid: string) => Parameters<typeof toHost>[0]): Promise<Outcome> => {
    const rid = `s${(counter += 1)}`;

    return new Promise((resolve) => {
      waiting.set(rid, resolve);
      toHost(message(rid));
    });
  };

  const port: DeckPort = {
    run: (card, decision: Settled) => asked((rid) => ({ kind: ToHost.SwipesRun, card, decision, rid })),
    revert: (card, decision: Settled) => asked((rid) => ({ kind: ToHost.SwipesRevert, card, decision, rid })),
    change: (card) => onchange(card)
  };

  const signature = (list: DeckCard[]): string => list.map((card) => `${card.id}:${card.members.join(',')}`).join('|');

  const decide = (decision: Decision) => {
    if (deck?.decide(decision) === Step.OpenedChat) {
      return;
    }
    version += 1;
  };

  const hush = (agent: string) => toHost({ kind: ToHost.SwipesHush, agent });

  const confirm = () => {
    deck?.confirm();
    version += 1;
  };

  const undo = async () => {
    await deck?.undo();
    version += 1;
  };

  function key(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    const editing = target?.matches('input, textarea, [contenteditable="true"]') ?? false;
    const act = actOfKey({ key: event.key, meta: event.metaKey, ctrl: event.ctrlKey, alt: event.altKey, editing });
    if (act === null) {
      return;
    }
    event.preventDefault();
    if (act === KeyAct.Undo) {
      void undo();
    } else if (act === KeyAct.Confirm) {
      confirm();
    } else if (act === KeyAct.Cancel) {
      deck?.cancel();
      version += 1;
    } else {
      decide(act);
    }
  }

  onMount(() => {
    let alive = true;
    fromHost((message) => {
      if (!alive) {
        return;
      }
      if (message.kind === ToView.SwipesOutcome) {
        const done = waiting.get(message.rid);
        waiting.delete(message.rid);
        done?.(message.ok ? { ok: true } : { ok: false, reason: message.reason ?? '' });
        version += 1;
      }
    });
    return () => {
      alive = false;
    };
  });

  let shownSignature: string | null = null;

  $effect(() => {
    const next = signature(cards);
    if (next === shownSignature) {
      return;
    }
    shownSignature = next;
    if (deck === null) {
      deck = new Deck(cards, port);
    } else {
      deck.sync(cards);
    }
    version += 1;
  });

  const seen = <T,>(read: () => T): T => {
    void version;

    return read();
  };

  const current = $derived(seen(() => deck?.current() ?? null));
  const undoable = $derived(seen(() => deck?.canUndo() ?? false));
  const asking = $derived(seen(() => deck?.confirming() ?? false));
  const failure = $derived(seen(() => (current ? (deck?.failureOf(current.id) ?? null) : null)));
  const line = $derived(readyLine(cards.length));
</script>

<svelte:window onkeydown={key} />

<section class="place" aria-label="Swipes" data-testid="swipes-place">
  <header>
    <h2>swipes</h2>
    {#if line}<span class="line">{line}</span>{/if}
  </header>

  {#if current}
    <article class="card" data-testid="swipe-card">
      <h3>{current.title}</h3>
      <p class="why">{current.agent}: {current.why}</p>
      {#if current.preview.kind === CardKind.Outside}
        <div class="mail">
          <div>To {current.preview.to}</div>
          <div>{current.preview.subject}</div>
          <pre>{current.preview.body}</pre>
        </div>
      {:else if current.preview.kind === CardKind.Problem}
        <p>{current.preview.broke}</p>
        {#if current.preview.fix}<p>{current.preview.fix}</p>{/if}
      {:else if current.preview.kind === CardKind.AgentWork}
        <p>{current.preview.summary} · {current.preview.files} files</p>
      {:else if current.preview.kind === CardKind.Offer}
        <ul>{#each current.preview.findings as finding}<li>{finding}</li>{/each}</ul>
      {:else if current.preview.kind === CardKind.ContentChange}
        <ul>{#each current.preview.fields as field}<li>{field.label}</li>{/each}</ul>
      {:else}
        <p>{current.preview.routes.join(', ')} · {current.preview.files} files</p>
      {/if}
      {#if allLabel(current)}<p class="all">{allLabel(current)}</p>{/if}
      {#if failure}<p class="failed" role="alert">{failure}</p>{/if}
      <footer>
        <button type="button" onclick={() => decide(Decision.No)} data-testid="swipe-no">No</button>
        <button type="button" onclick={() => decide(Decision.Later)}>Later</button>
        <button type="button" onclick={() => decide(Decision.Change)}>Change it</button>
        {#if asking}
          <button type="button" class="yes" onclick={confirm} data-testid="swipe-confirm">Yes, {current.yesLabel.toLowerCase()}</button>
        {:else}
          <button type="button" class="yes" onclick={() => decide(Decision.Yes)} data-testid="swipe-yes">{current.yesLabel}</button>
        {/if}
        <button type="button" onclick={() => hush(current.agent)} data-testid="swipe-hush">Hush {current.agent}</button>
      </footer>
    </article>
  {:else}
    <p class="empty" data-testid="swipes-empty">Nothing needs you.</p>
  {/if}
  <button type="button" class="undo" disabled={!undoable} onclick={undo} data-testid="swipe-undo">Undo</button>
</section>

<style>
  .place {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    color: var(--ui-text);
  }

  h2 {
    margin: 0;
    font-size: var(--ui-text-xl);
    letter-spacing: -0.04em;
    font-weight: 600;
  }

  .line,
  .why {
    color: var(--ui-text-muted, var(--ui-text));
    font-size: var(--ui-text-sm, 12px);
  }

  .card {
    background: var(--ui-panel);
    border-radius: var(--ui-radius-md);
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  h3 {
    margin: 0;
    font-size: var(--ui-text-lg, 15px);
    font-weight: 600;
  }

  .mail pre {
    white-space: pre-wrap;
    font-family: inherit;
  }

  .failed {
    color: var(--ui-accent-text);
  }

  footer {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .yes {
    background: var(--ui-accent-solid);
    color: var(--ui-accent-ink);
    border-radius: var(--ui-radius-sm);
    padding: 4px 12px;
  }
</style>
