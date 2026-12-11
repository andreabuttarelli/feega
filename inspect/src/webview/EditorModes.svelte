<script lang="ts">
  import { SWITCH_LABEL, SwitchMode } from './editor-mode';

  const MODES = Object.values(SwitchMode);

  type Props = { mode: SwitchMode; onmode: (mode: SwitchMode) => void };

  let { mode, onmode }: Props = $props();
</script>

<div class="modes" role="radiogroup" aria-label="Editor mode" data-testid="editor-modes">
  {#each MODES as each (each)}
    <button type="button" role="radio" aria-label={SWITCH_LABEL[each]} aria-checked={mode === each} class:on={mode === each} title={each === SwitchMode.Flows ? `${SWITCH_LABEL[each]} (G)` : SWITCH_LABEL[each]} data-mode={each} data-testid={`${each}-mode`} onclick={() => onmode(each)}>
      {SWITCH_LABEL[each]}
    </button>
  {/each}
</div>

<style>
  .modes {
    display: flex;
    align-items: center;
    flex: none;
    gap: 2px;
    height: var(--topbar-control-h);
    box-sizing: border-box;
    padding: var(--topbar-seg-pad);
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
  }

  .modes button {
    display: flex;
    align-items: center;
    height: calc(var(--topbar-control-h) - 2 * var(--topbar-seg-pad));
    padding: 0 9px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    white-space: nowrap;
    cursor: pointer;
  }

  .modes button:hover {
    color: var(--ui-text);
  }

  .modes button.on {
    background: var(--ui-thumb);
    color: var(--ui-thumb-ink);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.18), 0 0 0 0.5px rgb(0 0 0 / 0.06);
  }
</style>
