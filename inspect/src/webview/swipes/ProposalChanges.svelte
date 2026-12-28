<script lang="ts">
  import DiffView from '../DiffView.svelte';
  import Segmented from '../Segmented.svelte';
  import type { ProposalPart } from '../../host/proposals/parts';
  import { acceptParts, parted } from './swipe-deck.svelte';

  const KEEP = 'keep';
  const REMOVE = 'remove';
  type Pick = typeof KEEP | typeof REMOVE;

  type Props = { id: string; agent: string; onask: (note: string) => void };

  let { id, agent, onask }: Props = $props();

  const OPTIONS: { value: Pick; label: string }[] = [
    { value: KEEP, label: 'Keep' },
    { value: REMOVE, label: 'Remove' }
  ];

  let removed = $state<string[]>([]);
  let notes = $state<Record<string, string>>({});
  let commenting = $state<string | null>(null);
  let version = '';

  const shown = $derived(parted[id]);
  const changes = $derived(shown?.parts?.changes ?? []);
  const kept = $derived(changes.filter((change) => !removed.includes(change.id)));
  const commented = $derived(changes.filter((change) => notes[change.id]?.trim()));

  $effect.pre(() => {
    const next = shown?.parts?.version ?? '';
    if (next !== version) {
      version = next;
      removed = [];
      notes = {};
    }
  });

  const titleOf = (other: string) => changes.find((change) => change.id === other)?.title ?? other;

  function choose(change: ProposalPart, pick: Pick) {
    const together = [change.id, ...change.linked];
    const rest = removed.filter((one) => !together.includes(one));
    removed = pick === REMOVE ? [...rest, ...together] : rest;
  }

  const ask = () => onask(commented.map((change) => `${change.title}: ${notes[change.id].trim()}`).join('\n'));
</script>

<div class="changes" data-testid="proposal-changes">
  {#if shown?.reason}<p class="warn" role="alert" data-testid="proposal-changes-problem">{shown.reason}</p>{/if}
  {#if !shown}<p class="meta">Loading changes…</p>{/if}
  {#each changes as change (change.id)}
    <section class="change" class:out={removed.includes(change.id)} data-testid="proposal-change">
      <h4 data-testid="proposal-change-title">{change.title}</h4>
      <p class="meta">{agent} · +{change.added} −{change.removed}</p>
      {#if change.linked.length}
        <p class="meta" data-testid="proposal-change-linked">Goes together with {change.linked.map(titleOf).join(', ')}. They need each other.</p>
      {/if}
      <DiffView diffs={change.files} testid="proposal-change-diff" />
      <div class="row">
        <Segmented options={OPTIONS} value={removed.includes(change.id) ? REMOVE : KEEP} label="Keep or remove {change.title}" testid="proposal-change" onpick={(pick) => choose(change, pick)} />
        <button type="button" class="note-toggle" aria-expanded={commenting === change.id} data-testid="proposal-change-comment" onclick={() => (commenting = commenting === change.id ? null : change.id)}>Comment</button>
      </div>
      {#if commenting === change.id || notes[change.id]}
        <textarea rows="2" aria-label="Comment on {change.title}" placeholder="What should be different?" data-testid="proposal-change-note" bind:value={notes[change.id]}></textarea>
      {/if}
    </section>
  {/each}
  {#if commented.length}
    <button type="button" class="ask" data-testid="proposal-changes-ask" onclick={ask}>Ask {agent} about {commented.length === 1 ? '1 comment' : `${commented.length} comments`}</button>
  {/if}
  {#if shown?.parts}
    <button type="button" class="apply" disabled={!kept.length} data-testid="proposal-changes-apply" onclick={() => acceptParts(id, { version, keep: kept.map((change) => change.id) })}>Apply {kept.length} of {changes.length}</button>
  {/if}
</div>

<style>
  .changes,
  .change {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  .changes {
    gap: 16px;
  }

  h4,
  p {
    margin: 0;
  }

  h4 {
    color: #f1efe9;
    font-size: var(--sh-t14);
    font-weight: 600;
  }

  .meta {
    color: #b9b4aa;
    font-size: var(--sh-t12);
  }

  .warn {
    color: #ff8a57;
    font-size: var(--sh-t12-5);
  }

  .out h4,
  .out :global([data-testid='proposal-change-diff']) {
    opacity: 0.45;
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .note-toggle {
    padding: 0;
    border: 0;
    background: none;
    color: #b9b4aa;
    font: inherit;
    font-size: var(--sh-t12);
    cursor: pointer;
  }

  textarea {
    padding: 8px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: var(--sh-raised);
    color: #f1efe9;
    font: inherit;
    font-size: var(--sh-t12-5);
    resize: vertical;
  }

  .ask,
  .apply {
    height: var(--sh-h44);
    border: 0;
    border-radius: 999px;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .ask {
    background: var(--sh-raised);
    color: #f1efe9;
  }

  .apply {
    background: var(--sh-warm);
    color: #fff;
  }

  .apply:disabled {
    opacity: 0.45;
    cursor: default;
  }
</style>
