<script lang="ts">
  import type { FormatEdit } from '@feega/site-text/i18n-format';
  import Lock from '@lucide/svelte/icons/lock';
  import type { FormatInfo } from '../host/content/formats';
  import { FieldKind, editOf, fieldsOf } from './format-fields';

  type Props = { format: FormatInfo | null; hint: string | null; onedit: (edit: FormatEdit) => void };

  let { format, hint, onedit }: Props = $props();

  const fields = $derived(format ? fieldsOf(format) : []);
  const commit = (name: string, was: string, value: string) => value !== was && onedit(editOf(name, value));
</script>

<section class="format" data-section="format" data-testid="format">
  <div class="head"><span class="label">Format</span>{#if format}<span class="what" data-testid="format-what">{format.description}</span>{/if}</div>
  {#if format}
    {#each fields as field (field.name)}
      <label class="field"><span>{field.label}</span>
        {#if field.kind === FieldKind.Choice}
          <select data-testid="format-field" data-name={field.name} value={field.value} onchange={(e) => commit(field.name, field.value, e.currentTarget.value)}>
            {#each field.choices ?? [] as choice (choice)}<option value={choice}>{choice}</option>{/each}
          </select>
        {:else}
          <input type="text" data-testid="format-field" data-name={field.name} value={field.value} spellcheck="false" onblur={(e) => commit(field.name, field.value, e.currentTarget.value)} onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())} />
        {/if}
      </label>
    {/each}
  {:else if hint}
    <p class="locked" data-testid="format-locked"><Lock size={11} />{hint}</p>
  {/if}
</section>

<style>
  .format {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 12px;
    border-bottom: 1px solid var(--ui-divider, #333);
  }

  .head {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }

  .what {
    color: var(--ui-text-2, #999);
    font-size: 11px;
  }

  .field {
    display: grid;
    grid-template-columns: 88px minmax(0, 1fr);
    align-items: center;
    gap: 8px;
    color: var(--ui-text-2);
    font-size: 11.5px;
  }

  input,
  select {
    box-sizing: border-box;
    height: 29px;
    padding: 0 9px;
    border: 1px solid var(--ui-field-border);
    border-radius: 7px;
    background: var(--ui-input);
    box-shadow: none;
    color: var(--ui-text);
    font: inherit;
    font-size: 12px;
    transition: border-color 120ms ease, background-color 120ms ease, box-shadow 120ms ease;
  }

  input:hover,
  select:hover {
    border-color: var(--ui-field-border-hover);
    box-shadow: none;
  }

  input:focus,
  select:focus {
    border-color: var(--ui-accent);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--ui-accent) 22%, transparent);
    outline: none;
  }

  .locked {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }
</style>
