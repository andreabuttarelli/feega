<script lang="ts">
  import Minus from '@lucide/svelte/icons/minus';
  import Plus from '@lucide/svelte/icons/plus';
  import { DeviceMode } from './flow-devices';

  type Props = { mode: DeviceMode; percent: string; onmode: (mode: DeviceMode) => void; onzoom: (direction: 1 | -1) => void };

  let { mode, percent, onmode, onzoom }: Props = $props();

  const MODES = [DeviceMode.Phone, DeviceMode.Desktop];
  const LEGEND = [
    { kind: 'passed', label: 'Passed' },
    { kind: 'broken', label: 'Broken' },
    { kind: 'notrun', label: 'Not run' }
  ];
</script>

<div class="bar" data-testid="flows-topbar">
  <div class="title">
    <span class="name">Flows</span>
    <span class="sub">Recorded flows, screen by screen</span>
  </div>
  <div class="mid">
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
  <div class="zoom">
    <button type="button" aria-label="Zoom out" title="Zoom out (-)" onclick={() => onzoom(-1)}><Minus size={14} strokeWidth={1.5} /></button>
    <span class="percent" data-testid="flows-percent">{percent}</span>
    <button type="button" aria-label="Zoom in" title="Zoom in (+)" onclick={() => onzoom(1)}><Plus size={14} strokeWidth={1.5} /></button>
  </div>
</div>

<div class="hint" data-testid="flows-hint">Drag or scroll to move · Ctrl + scroll to zoom · click a screen to open it</div>

<style>
  .bar {
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    z-index: 6;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    height: 52px;
    padding: 0 16px;
    border-bottom: 1px solid var(--ui-divider);
    background: var(--ui-panel);
    font-size: var(--ui-text-xs);
    letter-spacing: -0.01em;
  }

  .title {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .name {
    color: var(--ui-text);
    font-size: 13px;
    font-weight: 600;
  }

  .sub {
    overflow: hidden;
    color: var(--ui-text-3, var(--ui-text-2));
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mid {
    display: flex;
    align-items: center;
    gap: 20px;
  }

  .seg {
    display: flex;
    padding: 2px;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-input);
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

  .zoom {
    display: flex;
    align-items: center;
    justify-self: end;
    gap: 2px;
    padding: 2px;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-input);
  }

  .zoom button {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .zoom button:hover {
    background: var(--ui-panel);
    color: var(--ui-text);
  }

  .percent {
    min-width: 40px;
    color: var(--ui-text-2);
    font-variant-numeric: tabular-nums;
    text-align: center;
  }

  .hint {
    position: absolute;
    bottom: 12px;
    left: 16px;
    z-index: 4;
    color: var(--ui-text-3, var(--ui-text-2));
    font-size: var(--ui-text-xs);
    opacity: 0.7;
    pointer-events: none;
  }
</style>
