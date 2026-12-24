<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import FileText from '@lucide/svelte/icons/file-text';
  import ImageIcon from '@lucide/svelte/icons/image';
  import LinkIcon from '@lucide/svelte/icons/link';
  import TypeIcon from '@lucide/svelte/icons/type';
  import type { PageChoice } from './board-tools.svelte';
  import PhoneFrame from './PhoneFrame.svelte';
  import { pageNameOf } from './phone';
  import { AddStep as Step, addressOf } from './phone-board';

  type Props = { pages: PageChoice[]; onnote: () => void; onpicture: (file: File) => void; onlink: (address: string) => void; onpage: (route: string) => void; onclose: () => void };

  let { pages, onnote, onpicture, onlink, onpage, onclose }: Props = $props();

  let step = $state(Step.Choose);
  let typed = $state('');
  let picker = $state<HTMLInputElement | null>(null);

  const address = $derived(addressOf(typed));

  function chosen(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    file && onpicture(file);
    input.value = '';
  }

  function submit(e: SubmitEvent) {
    e.preventDefault();
    address && onlink(address);
  }
</script>

<PhoneFrame title="add" label="Add to board" testid="phone-board-add" {onclose}>
  <div class="group">
    {#if step === Step.Choose}
      <button type="button" class="row" data-testid="board-add-note" onclick={onnote}><TypeIcon size={18} /><span>note</span></button>
      <button type="button" class="row" data-testid="board-add-picture" onclick={() => picker?.click()}><ImageIcon size={18} /><span>picture</span></button>
      <button type="button" class="row" data-testid="board-add-link" onclick={() => (step = Step.Link)}><LinkIcon size={18} /><span>link</span><ChevronRight size={18} /></button>
      {#if pages.length > 0}
        <button type="button" class="row" data-testid="board-add-page" onclick={() => (step = Step.Page)}><FileText size={18} /><span>a page of your app</span><ChevronRight size={18} /></button>
      {/if}
    {:else if step === Step.Link}
      <form class="row form" onsubmit={submit}>
        <input type="text" inputmode="url" name="url" placeholder="paste an address" aria-label="Link address" autocapitalize="off" autocomplete="off" spellcheck="false" enterkeyhint="go" bind:value={typed} data-testid="board-add-link-input" />
        <button type="submit" class="go" disabled={address === null} data-testid="board-add-link-go">add</button>
      </form>
    {:else}
      {#each pages as page (page.route)}
        <button type="button" class="row" data-testid="board-add-page-row" onclick={() => onpage(page.route)}><span>{pageNameOf(page.route)}</span></button>
      {/each}
    {/if}
  </div>
  <input class="file" type="file" accept="image/*" bind:this={picker} onchange={chosen} aria-label="Add picture" />
</PhoneFrame>

<style>
  .group {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--ui-divider);
    border-radius: 20px;
    background: var(--ui-input);
  }

  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 56px;
    padding: 0 16px;
    border: 0;
    border-bottom: 1px solid var(--ui-divider);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  .row:last-child {
    border-bottom: 0;
  }

  .row span {
    flex: 1;
  }

  .form {
    gap: 8px;
  }

  input[type='text'] {
    flex: 1;
    min-width: 0;
    height: 44px;
    border: 0;
    background: none;
    color: inherit;
    font-size: 16px;
  }

  .go {
    min-height: 44px;
    padding: 0 18px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--phone-feego);
    color: #fff;
    font: inherit;
    font-weight: 500;
  }

  .go:disabled {
    opacity: 0.4;
  }

  .file {
    display: none;
  }
</style>
