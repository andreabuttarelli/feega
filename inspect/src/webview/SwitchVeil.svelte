<script lang="ts">
  import { SwitchPhase, type TreeSwitch } from '../host/tree-switch';

  let { switching }: { switching: TreeSwitch } = $props();

  const text = $derived(switching.run ? 'Opening its copy…' : 'Switching…');
</script>

{#if switching.phase === SwitchPhase.Moving}
  <div class="veil" data-testid="switch-veil" role="status">
    <span class="spinner" aria-hidden="true"></span>
    <span data-testid="switch-veil-text">{text}</span>
  </div>
{:else if switching.phase === SwitchPhase.Failed && switching.run === null}
  <div class="error" data-testid="switch-error" role="alert">{switching.error}</div>
{/if}

<style>
  .veil {
    position: absolute;
    inset: 0;
    z-index: 29;
    display: flex;
    align-items: flex-start;
    justify-content: flex-end;
    gap: 10px;
    padding: 16px 24px;
    background: color-mix(in srgb, var(--ui-bg, #111) 45%, transparent);
    color: var(--ui-text);
    font-size: var(--ui-text-sm, 13px);
    font-weight: 600;
  }

  .spinner {
    width: 16px;
    height: 16px;
    border: 2px solid currentColor;
    border-right-color: transparent;
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .error {
    position: absolute;
    top: 8px;
    left: 50%;
    z-index: 29;
    transform: translateX(-50%);
    padding: 6px 12px;
    border: 1px solid var(--ui-danger, #d33);
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    color: var(--ui-text);
    font-size: var(--ui-text-sm, 13px);
  }
</style>
