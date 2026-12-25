<script lang="ts">
  import CircleX from '@lucide/svelte/icons/circle-x';
  import Search from '@lucide/svelte/icons/search';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import { FlowAudience } from '../host/flow-record';
  import FlowsDeviceSwitch from './FlowsDeviceSwitch.svelte';
  import { deviceChoice, deviceOfFlow } from './flow-devices.svelte';
  import { flowList } from './flow-list-state.svelte';
  import { audienceOf, attentionOf } from './journeys';
  import { journeyPick, journeys, jumpTo, shownAudience, shownMode } from './journeys-state.svelte';

  const AUDIENCES = [
    { audience: FlowAudience.Human, label: 'People' },
    { audience: FlowAudience.Agent, label: 'Agents' }
  ];

  const attention = $derived(attentionOf(journeys.flows, journeys.marks));
  const audience = $derived(shownAudience());
  const devices = $derived(new Set(journeys.flows.filter((one) => audienceOf(one) === FlowAudience.Human).map(deviceOfFlow)).size);
  const find = () => (audience === FlowAudience.Agent ? flowList.agents() : flowList.find());
</script>

<div class="group" role="group" aria-label="Audience">
  {#each AUDIENCES as one (one.audience)}
    <button type="button" class="pill" class:on={audience === one.audience} aria-pressed={audience === one.audience} data-testid="journeys-audience" data-audience={one.audience} onclick={() => (journeyPick.audience = one.audience)}>{one.label}</button>
  {/each}
</div>
{#if audience === FlowAudience.Human && devices > 1}<span class="devices"><FlowsDeviceSwitch mode={shownMode()} onmode={(next) => (deviceChoice.chosen = next)} /></span>{/if}
<button type="button" class="pill solid" data-testid="journeys-record" title="Record a flow: use the page, Feega draws each step" onclick={() => flowList.record()}>Record a flow</button>
<button type="button" class="pill" data-testid="journeys-find" onclick={find}>{audience === FlowAudience.Agent ? 'Find agent flows' : 'Find my flows'}</button>
{#if flowList.missing > 0}<button type="button" class="pill" data-testid="journeys-fill" title="Open each flow's pages and take the pictures it lacks. Nothing is written in your project." onclick={() => flowList.fill()}>Take missing pictures ({flowList.missing})</button>{/if}
<label class="search"><Search size={13} /><input type="search" placeholder="Search pages and journeys" data-testid="journeys-search" bind:value={journeyPick.query} /></label>
{#if attention.broken.length > 0 || attention.findings > 0}
  <div class="attention" data-testid="journeys-attention">
    <span>Needs attention</span>
    {#if attention.broken.length > 0}<button type="button" class="pill solid broken" data-testid="journeys-broken" onclick={() => jumpTo(attention.broken[0])}><CircleX size={13} />{attention.broken.length} broken {attention.broken.length === 1 ? 'journey' : 'journeys'}</button>{/if}
    {#if attention.findings > 0}<button type="button" class="pill solid finding" data-testid="journeys-findings" onclick={() => jumpTo(attention.withFindings!)}><TriangleAlert size={13} />{attention.findings} agent {attention.findings === 1 ? 'finding' : 'findings'}</button>{/if}
  </div>
{/if}

<style>
  .group {
    display: flex;
    gap: 2px;
  }

  .devices :global(.legend) {
    display: none;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 12px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    white-space: nowrap;
    cursor: pointer;
  }

  .pill:hover,
  .pill.on,
  .pill.solid {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .search {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 6px;
    min-width: 140px;
    max-width: 260px;
    margin-left: auto;
    padding: 0 10px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-3);
  }

  .search input {
    width: 100%;
    min-width: 0;
    padding: 5px 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .attention {
    display: flex;
    flex-basis: 100%;
    align-items: center;
    gap: 8px;
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .broken {
    color: var(--ui-danger, #e5484d);
  }

  .finding {
    color: var(--ui-orange);
  }
</style>
