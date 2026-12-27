<script lang="ts">
  import { TEXT_TAGS } from '@feega/live-edit/retag';
  import { ToHost } from '../messages';
  import { toHost } from './host';

  let { at, tag }: { at: string; tag: string } = $props();
</script>

<select aria-label="Tag" data-field="tag" value={tag} onchange={(e) => toHost({ kind: ToHost.Retag, at, to: e.currentTarget.value })}>
  {#each TEXT_TAGS as option (option)}
    <option value={option}>{option}</option>
  {/each}
</select>

<style>
  select {
    flex: 1;
    box-sizing: border-box;
    min-width: 0;
    height: 29px;
    padding: 0 10px;
    border: 1px solid var(--ui-field-border);
    border-radius: 7px;
    background: var(--ui-input);
    box-shadow: none;
    color: var(--ui-text);
    font: inherit;
    font-size: 12px;
    transition: border-color 120ms ease, background-color 120ms ease, box-shadow 120ms ease;
  }

  select:hover {
    border-color: var(--ui-field-border-hover);
    box-shadow: none;
  }

  select:focus-visible {
    border-color: var(--ui-accent);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--ui-accent) 22%, transparent);
    outline: none;
  }
</style>
