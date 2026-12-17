<script lang="ts">
  import { DeviceMode } from './flow-devices.svelte';

  type Props = { mode: DeviceMode; onmode: (mode: DeviceMode) => void };

  let { mode, onmode }: Props = $props();

  const MODES = [DeviceMode.Phone, DeviceMode.Desktop];
  const LEGEND = [
    { kind: 'passed', label: 'Passed' },
    { kind: 'broken', label: 'Broken' },
    { kind: 'notrun', label: 'Not run' }
  ];
</script>

<div class="mid" data-testid="flows-topbar">
  <div class="seg" role="group" aria-label="Device">
    {#each MODES as one (one)}
      <button type="button" class:on={mode === one} data-testid={`flows-mode-${one}`} onclick={() => onmode(one)}>{one === DeviceMode.Phone ? 'Phone' : 'Desktop'}</button>
    {/each}
  </div>
  <div class="legend">
    {#each LEGEND as item (item.kind)}
      <span class="key"><i class={item.kind}></i>{item.label}</span>
    {/each}
  </div>
</div>

<style>

  .mid {
    display: flex;
    font-size: var(--ui-text-xs);
    letter-spacing: -0.01em;
    align-items: center;
    gap: 20px;
  }

  .seg {
    display: flex;
    padding: 2px;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-input);
  }

  .seg button:focus {
    outline: none;
  }

  .seg button:focus-visible {
    outline: 1px solid var(--ui-accent);
    outline-offset: -1px;
  }

  .seg button {
    padding: 4px 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  .seg button.on {
    background: var(--ui-panel);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--ui-text) 8%, transparent),
      0 1px 3px color-mix(in srgb, #000 12%, transparent);
    color: var(--ui-text);
  }

  .legend {
    display: flex;
    gap: 14px;
    color: var(--ui-text-2);
  }

  .key {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }

  i.passed {
    background: var(--ui-success, #30a46c);
  }

  i.broken {
    background: var(--ui-danger, #e5484d);
  }

  i.notrun {
    background: var(--ui-orange, #d97a2b);
  }

</style>
