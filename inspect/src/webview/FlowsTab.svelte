<script module lang="ts">
  import type { Component } from 'svelte';
  import FlowJourneys from './FlowJourneys.svelte';
  import FlowMapTab from './FlowMapTab.svelte';
  import FlowStates from './FlowStates.svelte';
  import JourneysBar from './JourneysBar.svelte';
  import { FlowsView } from './journeys';

  const VIEWS: { view: FlowsView; label: string; body: Component; tools?: Component }[] = [
    { view: FlowsView.Journeys, label: 'Journeys', body: FlowJourneys, tools: JourneysBar },
    { view: FlowsView.States, label: 'Pages and states', body: FlowStates },
    { view: FlowsView.Map, label: 'Map', body: FlowMapTab }
  ];
  const NOT_READY = [FlowsView.States, FlowsView.Map];
  const OFFERED = VIEWS.filter((one) => !NOT_READY.includes(one.view));

  const picked = $state({ view: FlowsView.Journeys });
</script>

<script lang="ts">
  const current = $derived(VIEWS.find((one) => one.view === picked.view)!);
</script>

<div class="flows-tab" data-testid="flows-tab">
  <header class="bar">
    {#if OFFERED.length > 1}
      <div class="switch" role="group" aria-label="View">
        {#each OFFERED as one (one.view)}
          <button type="button" class:on={picked.view === one.view} aria-pressed={picked.view === one.view} data-testid="flows-view" data-view={one.view} onclick={() => (picked.view = one.view)}>{one.label}</button>
        {/each}
      </div>
    {/if}
    {#if current.tools}<current.tools />{/if}
  </header>
  <div class="body">
    <current.body />
  </div>
</div>

<style>
  .flows-tab {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 10px;
    padding: 8px 12px;
  }

  .switch {
    display: flex;
    gap: 2px;
    padding-right: 6px;
    border-right: 1px solid var(--ui-divider);
  }

  .switch button {
    padding: 5px 12px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .switch button:hover,
  .switch button.on {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .body {
    position: relative;
    flex: 1;
    min-height: 0;
  }
</style>
