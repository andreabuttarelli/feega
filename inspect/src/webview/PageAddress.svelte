<script lang="ts">
  import { Popover } from 'bits-ui';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import { labelOf } from '../route-match';
  import { NOT_FOUND_PATH, NOT_FOUND_VALUE } from './pages';
  import { slugPath, type PageBar } from './params-bar';
  import SampleMenu from './SampleMenu.svelte';
  import { TargetKind } from './sample-values';

  type Props = { bar: PageBar | null; address: string; path: string; onopen: (path: string) => void; onadd: (pattern: string, path: string) => void };

  let { bar, address = $bindable(), path, onopen, onadd }: Props = $props();

  let typing = $state(false);
  let typed = $state('');
  let input = $state<HTMLInputElement>();

  $effect(() => {
    void path;
    typing = false;
  });

  const chips = $derived(bar !== null && !typing);
  const isNotFound = (text: string) => text === NOT_FOUND_VALUE;

  function edit() {
    typing = true;
    queueMicrotask(() => input?.select());
  }

  function visit(target: string | null, pattern: string) {
    if (target === null) {
      return;
    }
    onadd(pattern, target);
    onopen(target);
    typed = '';
  }

  const labelFor = (text: string) => (isNotFound(text) ? 'Not found (404)' : text);
</script>

{#if chips && bar}
  <div class="path" role="presentation" data-testid="address-path" onclick={edit}>
    {#each bar.parts as part, index (index)}
      <span class="slash">/</span>
      {#if part.param === null}
        <span class="text">{part.text}</span>
      {:else}
        {@const name = part.param}
        <Popover.Root>
          <Popover.Trigger class="chip" data-testid="param-chip" data-param={name} onclick={(e) => e.stopPropagation()}>{labelFor(part.text) || name}<ChevronDown size={12} /></Popover.Trigger>
          <Popover.Portal>
            <Popover.Content class="dropdown-menu params-pop" align="start" sideOffset={8}>
              {#each bar.row.examples as example (example.path)}
                <button type="button" class="dropdown-item" class:on={example.current} data-testid="param-item" data-path={example.path} onclick={() => onopen(example.path)}>{labelOf(bar.row.route, example.path)}</button>
              {/each}
              {#if bar.row.notFound}
                <button type="button" class="dropdown-item" class:on={bar.row.notFound.current} data-testid="param-not-found" data-path={bar.row.notFound.path} onclick={() => onopen(bar.row.notFound!.path)}>Not found (404)</button>
              {/if}
              <button type="button" class="dropdown-item" data-testid="param-error-page" data-path={NOT_FOUND_PATH} onclick={() => onopen(NOT_FOUND_PATH)}>Error page</button>
              <div class="box">
                <input type="text" spellcheck="false" autocomplete="off" placeholder={`Type a ${name}…`} aria-label={`Value for ${name}`} data-testid="param-input" bind:value={typed} onkeydown={(e) => e.key === 'Enter' && visit(slugPath(bar.row.route, path, name, typed), bar.row.route)} />
                <SampleMenu target={{ kind: TargetKind.Route }} onpick={(value) => visit(slugPath(bar.row.route, path, name, value), bar.row.route)} />
              </div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      {/if}
    {/each}
  </div>
{:else}
  <input class="route" bind:this={input} bind:value={address} aria-label="Route" placeholder="Search or enter a path" data-testid="address" spellcheck="false" onblur={() => (typing = false)} />
{/if}

<style>
  .route {
    flex: 1;
    min-width: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    outline: none;
  }

  .path {
    display: flex;
    flex: 1;
    align-items: center;
    min-width: 0;
    font-size: var(--ui-text-sm);
    cursor: text;
  }

  .slash,
  .text {
    color: var(--ui-text);
  }

  .slash {
    margin: 0 1px;
    color: var(--ui-text-3);
  }

  .text {
    white-space: nowrap;
  }

  .box {
    position: relative;
    margin: 4px 4px 2px;
  }

  .box input {
    box-sizing: border-box;
    width: 100%;
    height: 26px;
    padding: 0 28px 0 8px;
    border: 1px solid transparent;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    outline: none;
  }

  .box input:focus {
    border-color: var(--ui-accent);
  }

  .dropdown-item {
    width: 100%;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .dropdown-item:hover,
  .dropdown-item.on {
    background: var(--ui-input);
  }
</style>
