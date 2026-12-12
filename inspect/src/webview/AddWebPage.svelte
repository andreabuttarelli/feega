<script lang="ts">
  import Globe from '@lucide/svelte/icons/globe';
  import Plus from '@lucide/svelte/icons/plus';
  import X from '@lucide/svelte/icons/x';
  import { externalTarget, refusedOf } from '../host/external-origins';
  import type { ExternalOffer } from '../host/external-offers';

  type Props = { added: string[]; offers: ExternalOffer[]; oncheck: () => void; onadd: (url: string) => void; onremove: (url: string) => void; onopen: (url: string) => void };

  let { added, offers, oncheck, onadd, onremove, onopen }: Props = $props();

  let editing = $state(false);
  let typed = $state('');
  let refusal = $state<string | null>(null);

  const fresh = $derived(offers.filter((offer) => !added.includes(offer.url)));

  function start() {
    editing = true;
    oncheck();
  }

  function submit(url: string) {
    const target = externalTarget(url);
    if (refusedOf(target)) {
      refusal = target.reason;
      return;
    }
    onadd(target.url);
    typed = '';
    refusal = null;
    editing = false;
  }

  function keydown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      submit(typed);
    }
    if (e.key === 'Escape') {
      editing = false;
      refusal = null;
    }
  }

  const labelOf = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');

  function focus(node: HTMLInputElement) {
    node.focus();
  }
</script>

<div class="web" data-testid="add-web-page">
  {#each added as url (url)}
    <div class="added" data-testid="web-page-row">
      <button type="button" class="open" title="Open this page" onclick={() => onopen(url)}><Globe size={12} /><span>{labelOf(url)}</span></button>
      <button type="button" class="remove" aria-label={`Remove ${labelOf(url)}`} data-testid="web-page-remove" onclick={() => onremove(url)}><X size={12} /></button>
    </div>
  {/each}
  {#if editing}
    <input type="text" spellcheck="false" autocomplete="off" placeholder="localhost:4001 or https://…" aria-label="Web page address" data-testid="web-page-input" use:focus bind:value={typed} onkeydown={keydown} />
    {#if refusal}<p class="refusal" data-testid="web-page-refusal">{refusal}</p>{/if}
    {#each fresh as offer (offer.url)}
      <button type="button" class="offer" data-testid="web-page-offer" onclick={() => submit(offer.url)}><span>{offer.name}</span><small>{labelOf(offer.url)}</small></button>
    {/each}
  {:else}
    <button type="button" class="add" data-testid="add-web-page-button" onclick={start}><Plus size={12} />Add web page</button>
  {/if}
</div>

<style>
  .web {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 4px 8px 8px;
    border-top: 1px solid var(--ui-divider);
  }

  .added {
    display: flex;
    align-items: center;
  }

  button {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    text-align: left;
    cursor: pointer;
  }

  button:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .open {
    flex: 1;
    min-width: 0;
  }

  .open span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .offer {
    justify-content: space-between;
  }

  .offer small {
    color: var(--ui-text-3);
  }

  input {
    box-sizing: border-box;
    width: 100%;
    height: 24px;
    padding: 0 8px;
    border: 1px solid transparent;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    outline: none;
  }

  input:focus {
    border-color: var(--ui-accent);
  }

  .refusal {
    margin: 0;
    color: var(--ui-danger, #e5484d);
    font-size: var(--ui-text-xs);
  }
</style>
