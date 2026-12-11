<script lang="ts">
  import { RecordPhase } from './flows-state.svelte';

  type Props = { phase: RecordPhase; steps: number; onstop: () => void; onsave: (name: string) => void; ondiscard: () => void };

  let { phase, steps, onstop, onsave, ondiscard }: Props = $props();
  let name = $state('');

  const save = () => name.trim() !== '' && onsave(name.trim());
</script>

<div class="bar" data-testid="record-bar" role="status">
  {#if phase === RecordPhase.Recording}
    <span class="dot" aria-hidden="true"></span>
    <span data-testid="record-count">Recording · {steps} {steps === 1 ? 'step' : 'steps'}</span>
    <button type="button" data-testid="record-stop" onclick={onstop}>Stop</button>
  {:else}
    <input data-testid="record-name" placeholder="Name this flow" bind:value={name} onkeydown={(e) => e.key === 'Enter' && save()} />
    <button type="button" data-testid="record-save" disabled={name.trim() === ''} onclick={save}>Save</button>
    <button type="button" data-testid="record-discard" onclick={ondiscard}>Discard</button>
  {/if}
</div>

<style>
  .bar {
    position: absolute;
    top: 12px;
    left: 50%;
    z-index: 30;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 10px;
    transform: translateX(-50%);
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: 12px;
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ui-orange);
  }

  button,
  input {
    font: inherit;
    color: inherit;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: none;
    padding: 2px 8px;
  }

  button {
    cursor: pointer;
  }
</style>
