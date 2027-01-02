<script lang="ts">
  import { untrack } from 'svelte';
  import X from '@lucide/svelte/icons/x';
  import { InboxAct } from '../inbox-item';
  import { openInbox } from '../swipe-state.svelte';
  import CardBody from './CardBody.svelte';
  import ProposalCheck from '../ProposalCheck.svelte';
  import StageGround from './StageGround.svelte';
  import ProposalChanges from './ProposalChanges.svelte';
  import { openBeforeAfter, Tone } from '../before-after/before-after.svelte';
  import { SourceKind } from '../before-after/source';
  import type { Proposal } from '../../host/proposals/proposal';
  import { Shape, wordsOf } from './card-words';
  import { lowerTitle } from './swipe-words';
  import { current, facts, failure, inboxAct, needsSure, proposalsOf, shapeOf, wantParts, wantPictures } from './swipe-deck.svelte';

  const card = $derived(current());
  const cardId = $derived(card?.id ?? null);
  const words = $derived(card ? wordsOf(card, shapeOf(card)) : null);

  const pages = $derived(card ? proposalsOf(card).filter((one) => !one.data) : []);

  const act = (next: InboxAct) => cardId && inboxAct({ act: next, id: cardId });

  function accept() {
    if (card && needsSure(card)) {
      openInbox(card.id);
      return;
    }
    act(InboxAct.Yes);
  }

  let picking = $state<string | null>(null);

  function pick(id: string) {
    picking = picking === id ? null : id;
    picking && wantParts(picking);
  }

  const decisions = (yes: string) => [
    { label: 'close this proposal', tone: Tone.Quiet, run: () => act(InboxAct.No) },
    { label: yes, tone: Tone.Primary, run: accept }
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
    <StageGround project={facts.project} />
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
    {#each pages as page (page.id)}
      <ProposalCheck proposal={page} />
    {/each}
    <div class="foot">
      <div class="actions">
        <button type="button" class="no" aria-label="Close this card" data-testid="chat-proposal-no" onclick={() => act(InboxAct.No)}><X size={14} /></button>
        {#if !picking}<button type="button" class="yes" data-testid="chat-proposal-yes" onclick={accept}>{words.yes}</button>{/if}
      </div>
      <button type="button" class="never" data-testid="chat-proposal-never" onclick={() => act(InboxAct.Never)}>Don't suggest this again</button>
    </div>
  </article>
{/if}

<style>
  .card {
    position: relative;
    display: grid;
    gap: 12px;
    padding: 16px;
    border-radius: 24px;
    isolation: isolate;
  }

  .card > :global(.ground) {
    z-index: -1;
  }

  .warn {
    margin: 0;
    color: #ff8a57;
    font-size: 13px;
  }

  .foot {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }

  .actions {
    display: flex;
    gap: 8px;
    width: 100%;
  }

  button {
    height: 28px;
    border: 0;
    border-radius: 999px;
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }

  .see {
    overflow: hidden;
    padding: 0 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .see,
  .no {
    background: rgb(8 8 8 / 0.72);
    color: #fff;
  }

  .no {
    display: grid;
    flex: none;
    place-items: center;
    width: 28px;
    padding: 0;
  }

  .yes {
    flex: 1;
    background: #ff5100;
    color: #fff;
  }

  .never {
    padding: 0 4px;
    background: none;
    color: #a6a6a6;
    font-weight: 500;
  }

  .never:hover {
    color: #fff;
  }
</style>
