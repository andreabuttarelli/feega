<script lang="ts">
  import { untrack } from 'svelte';
  import X from '@lucide/svelte/icons/x';
  import { Decision } from '../../../../packages/swipe-model/src';
  import CardBody from './CardBody.svelte';
  import ProposalChanges from './ProposalChanges.svelte';
  import { openBeforeAfter, Tone } from '../before-after/before-after.svelte';
  import { SourceKind } from '../before-after/source';
  import type { Proposal } from '../../host/proposals/proposal';
  import { Shape, wordsOf } from './card-words';
  import { lowerTitle } from './swipe-words';
  import { current, decide, facts, failure, neverAgain, proposalsOf, shapeOf, wantParts, wantPictures } from './swipe-deck.svelte';

  const card = $derived(current());
  const cardId = $derived(card?.id ?? null);
  const words = $derived(card ? wordsOf(card, shapeOf(card)) : null);

  const pages = $derived(card ? proposalsOf(card).filter((one) => !one.data) : []);

  let picking = $state<string | null>(null);

  function pick(id: string) {
    picking = picking === id ? null : id;
    picking && wantParts(picking);
  }

  const decisions = (yes: string) => [
    { label: 'close this proposal', tone: Tone.Quiet, run: () => decide(Decision.No) },
    { label: yes, tone: Tone.Primary, run: () => decide(Decision.Yes) }
  ];

  function compare({ id, route, line }: Proposal, yes: string) {
    openBeforeAfter({
      from: { kind: SourceKind.Page, ref: route },
      to: { kind: SourceKind.Proposal, ref: id },
      route,
      title: lowerTitle(line),
      actions: pages.length === 1 ? decisions(yes) : []
    });
  }

  $effect(() => {
    void cardId;
    untrack(() => card && wantPictures(card));
  });
</script>

{#if card && words}
  <article class="card" data-testid="chat-proposal">
    <CardBody {card} />
    {#if failure()}<p class="warn" role="alert" data-testid="swipe-failure">{failure()}</p>{/if}
    {#if words.shape === Shape.Change}
      {#each pages as page (page.id)}
        <button type="button" class="see" data-testid="chat-proposal-compare" onclick={() => compare(page, words.yes)}>see before and after{pages.length > 1 ? `: ${lowerTitle(page.line)}` : ''}</button>
        <button type="button" class="see" data-testid="chat-proposal-pick" aria-expanded={picking === page.id} onclick={() => pick(page.id)}>choose changes{pages.length > 1 ? `: ${lowerTitle(page.line)}` : ''}</button>
        {#if picking === page.id}
          <ProposalChanges id={page.id} agent={page.agent} onask={(note) => facts.talk(card, note)} />
        {/if}
      {/each}
    {/if}
    <div class="foot">
      <div class="actions">
        <button type="button" class="no" aria-label="Close this card" data-testid="chat-proposal-no" onclick={() => decide(Decision.No)}><X size={16} /></button>
        {#if !picking}<button type="button" class="yes" data-testid="chat-proposal-yes" onclick={() => decide(Decision.Yes)}>{words.yes}</button>{/if}
      </div>
      <button type="button" class="never" data-testid="chat-proposal-never" onclick={neverAgain}>Don't suggest this again</button>
    </div>
  </article>
{/if}

<style>
  .card {
    display: grid;
    gap: 12px;
    padding: 16px;
  }

  .warn {
    margin: 0;
    color: #ff8a57;
    font-size: var(--sh-t12-5);
  }

  .foot {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .actions {
    display: flex;
    gap: 8px;
  }

  .never {
    align-self: flex-start;
    height: auto;
    padding: 0 4px;
    border-radius: 0;
    background: none;
    color: #9a968e;
    font-size: var(--sh-t12);
    font-weight: 500;
  }

  .never:hover {
    color: #f1efe9;
  }

  button {
    height: var(--sh-h44);
    border: 0;
    border-radius: 999px;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .see {
    overflow: hidden;
    padding: 0 16px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .see,
  .no {
    background: var(--sh-raised);
    color: #f1efe9;
  }

  .no {
    display: grid;
    width: var(--sh-h44);
    place-items: center;
  }

  .yes {
    flex: 1;
    background: var(--sh-warm);
    color: #fff;
  }
</style>
