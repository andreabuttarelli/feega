<script lang="ts">
  import { placeCard, type CardSpot } from './float-card';
  import { CardState, canSee, closeCard, needsConfirm, openCard, peekedRef, seeRef, type OpenCard } from './git-refs.svelte';
  import { trees } from './worktree-panel.svelte';

  const CARD_WIDTH_PX = 300;
  const FILES_SHOWN = 6;
  const HTTPS = 'https://';

  let confirming = $state(false);
  let spot = $state<CardSpot | null>(null);

  const open = $derived(openCard());
  const card = $derived(open?.card ?? null);
  const files = $derived(card?.files.slice(0, FILES_SHOWN) ?? []);
  const more = $derived(card ? card.files.length - files.length : 0);
  const link = $derived(card?.url?.startsWith(HTTPS) ? card.url : null);

  $effect(() => {
    void trees.peeked;
    peekedRef();
  });

  $effect(() => {
    open?.token;
    confirming = false;
  });

  function see() {
    if (card && needsConfirm(card) && !confirming) {
      confirming = true;

      return;
    }
    seeRef(confirming);
    confirming = false;
  }

  function onkey(event: KeyboardEvent) {
    if (open && event.key === 'Escape') {
      event.stopPropagation();
      closeCard();
    }
  }

  let scrim = $state<HTMLElement>();

  function placeAt(node: HTMLElement, initial: OpenCard) {
    let current = initial;

    const place = () => {
      const field = scrim!.getBoundingClientRect();
      spot = placeCard({
        anchor: { x: current.anchor.left - field.left, y: current.anchor.top - field.top, width: CARD_WIDTH_PX, height: current.anchor.bottom - current.anchor.top },
        card: { width: CARD_WIDTH_PX, height: node.scrollHeight + node.offsetHeight - node.clientHeight },
        view: { x: 0, y: 0, width: field.width || window.innerWidth, height: field.height || window.innerHeight }
      });
    };

    const observer = new ResizeObserver(place);
    observer.observe(node);
    window.addEventListener('resize', place);
    place();

    return {
      update(next: OpenCard) {
        current = next;
        place();
      },
      destroy() {
        observer.disconnect();
        window.removeEventListener('resize', place);
      }
    };
  }
</script>

<svelte:window onkeydown={onkey} />

{#if open}
  <div class="scrim" role="presentation" bind:this={scrim} data-testid="ref-scrim" onclick={closeCard}></div>
  <div class="card" role="dialog" aria-label="Reference {open.token}" data-testid="ref-card" use:placeAt={open} style="left:{spot?.left ?? 0}px;top:{spot?.top ?? 0}px;max-width:{spot ? `${spot.maxWidth}px` : 'none'};max-height:{spot ? `${spot.maxHeight}px` : 'none'};visibility:{spot ? 'visible' : 'hidden'}">
    <div class="head"><span class="token">{open.token}</span>{#if card?.state}<span class="state" data-testid="ref-state">{card.state.toLowerCase()}</span>{/if}</div>
    {#if open.state === CardState.Loading}
      <p class="quiet">Loading</p>
    {:else if !card}
      <p class="quiet" data-testid="ref-gone">Nothing found for this reference.</p>
    {:else}
      <p class="title" data-testid="ref-title">{card.title}</p>
      {#if card.author}<p class="quiet" data-testid="ref-author">{card.author}{#if card.fork}{' · from a fork by '}{card.fork}{/if}</p>{/if}
      {#if files.length}
        <ul class="files" data-testid="ref-files">
          {#each files as file (file)}<li>{file}</li>{/each}
          {#if more > 0}<li class="quiet">and {more} more</li>{/if}
        </ul>
      {/if}
      {#if confirming && card.fork}
        <p class="warn" data-testid="ref-confirm">This pull request comes from a fork by {card.fork}. Showing it runs their code on your computer. Show it anyway?</p>
      {/if}
      {#if open.note}<p class="warn" data-testid="ref-note">{open.note}</p>{/if}
      <div class="actions">
        {#if link}<a class="action" href={link} target="_blank" rel="noreferrer noopener" data-testid="ref-github">Open on GitHub</a>{/if}
        {#if canSee(card)}
          <button type="button" class="primary" data-testid="ref-see" disabled={open.asking} onclick={see}>{confirming ? 'Show it' : open.asking ? 'Opening' : 'See in Feega'}</button>
          {#if confirming}<button type="button" class="action" data-testid="ref-cancel" onclick={() => (confirming = false)}>Cancel</button>{/if}
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 79;
  }

  .card {
    position: fixed;
    z-index: 80;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 300px;
    max-width: calc(100% - 16px);
    padding: 12px;
    overflow-y: auto;
    border: 1px solid var(--ui-border, rgb(255 255 255 / 0.12));
    border-radius: var(--ui-radius-lg, 12px);
    background: var(--ui-panel);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.35);
    color: var(--ui-text);
    font-size: var(--ui-text-sm, 13px);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .token {
    font-family: var(--ui-mono, ui-monospace, monospace);
    color: var(--ui-accent);
  }

  .state {
    padding: 1px 8px;
    border-radius: 999px;
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: 11px;
  }

  p {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .title {
    font-weight: 600;
  }

  .quiet {
    color: var(--ui-text-2);
    font-size: 12px;
  }

  .warn {
    color: var(--ui-orange);
    font-size: 12px;
  }

  .files {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-height: 120px;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
    font-family: var(--ui-mono, ui-monospace, monospace);
    font-size: 11px;
    color: var(--ui-text-2);
  }

  .files li {
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 4px;
  }

  .action,
  .primary {
    padding: 5px 10px;
    border: 1px solid var(--ui-border, rgb(255 255 255 / 0.12));
    border-radius: var(--ui-radius-md, 8px);
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 12px;
    text-decoration: none;
    cursor: pointer;
  }

  .primary {
    border-color: transparent;
    background: var(--ui-accent);
    color: #fff;
  }

  .primary:disabled {
    opacity: 0.6;
    cursor: default;
  }

  @media (max-width: 600px) {
    .card {
      right: 8px;
      bottom: 8px;
      left: 8px !important;
      top: auto !important;
      width: auto;
      max-width: none;
    }
  }
</style>
