<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import type { Choice } from './variant-controls';

  type Props = { name: string; choices: Choice[]; current: string | null; disabled: boolean; onhover: (option: string) => void; onleave: () => void; onchoose: (option: string) => void };

  let { name, choices, current, disabled, onhover, onleave, onchoose }: Props = $props();

  let open = $state(false);
  let query = $state('');
  let box = $state({ left: 0, top: 0, width: 0 });

  const shown = $derived(choices.filter((c) => c.label.toLowerCase().includes(query.trim().toLowerCase())));

  function show(e: MouseEvent) {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    box = { left: rect.left, top: rect.bottom + 2, width: rect.width };
    query = '';
    open = true;
  }

  function close() {
    open = false;
    onleave();
  }

  function pick(option: string) {
    open = false;
    onchoose(option);
  }

  function focus(node: HTMLElement) {
    node.focus();
  }
</script>

<svelte:window onpointerdown={() => open && close()} onkeydown={(e) => open && e.key === 'Escape' && close()} />

<button type="button" class="trigger" aria-haspopup="listbox" aria-expanded={open} aria-label={name} data-field={name} {disabled} onpointerdown={(e) => e.stopPropagation()} onclick={show}>
  <span>{current ?? 'unset'}</span>
  <ChevronDown size={12} />
</button>

{#if open}
  <div class="panel" role="presentation" style:left="{box.left}px" style:top="{box.top}px" style:min-width="{box.width}px" onpointerdown={(e) => e.stopPropagation()}>
    <input type="text" class="search" placeholder="Search" aria-label="Search {name}" bind:value={query} use:focus />
    <div class="list" role="listbox" tabindex="-1" aria-label={name} onpointerleave={onleave}>
      {#each shown as choice (choice.value)}
        <button type="button" role="option" aria-selected={choice.value === current} data-option={choice.value} onpointerenter={() => onhover(choice.value)} onfocus={() => onhover(choice.value)} onclick={() => pick(choice.value)}>
          <span>{choice.label}</span>
          {#if choice.isDefault}<em>default</em>{/if}
          {#if choice.value === current}<Check size={12} />{/if}
        </button>
      {:else}
        <p>No match</p>
      {/each}
    </div>
  </div>
{/if}

<style>
  .trigger {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: space-between;
    min-width: 0;
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .trigger:hover {
    border-color: var(--ui-field-border-hover);
  }

  .trigger:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .panel {
    position: fixed;
    z-index: 60;
    display: grid;
    gap: 2px;
    padding: 4px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-border), 0 8px 24px rgb(0 0 0 / 0.25);
    font-size: var(--ui-text-sm);
  }

  .search {
    height: 26px;
    padding: 0 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .list {
    display: grid;
    max-height: 220px;
    overflow-y: auto;
  }

  .list button {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .list button span {
    flex: 1;
  }

  .list button:hover,
  .list button:focus-visible {
    background: var(--ui-input-hover);
    outline: none;
  }

  em {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    font-style: normal;
  }

  p {
    margin: 0;
    padding: 6px 8px;
    color: var(--ui-text-3);
  }
</style>
