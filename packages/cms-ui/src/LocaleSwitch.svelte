<script lang="ts">
  import Languages from '@lucide/svelte/icons/languages';

  type Props = { locales: string[]; active: string | null; onpick: (locale: string) => void };

  let { locales, active, onpick }: Props = $props();

  const nameOf = (code: string) => {
    try {
      return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
    } catch {
      return code;
    }
  };
</script>

{#if locales.length > 1}
  <label class="locale" title="Language of the page" data-testid="locale-switch">
    <Languages size={14} />
    <select value={active ?? ''} aria-label="Language" data-testid="locale-select" onchange={(e) => onpick(e.currentTarget.value)}>
      {#if !active}<option value="" disabled>Language</option>{/if}
      {#each locales as code (code)}<option value={code}>{nameOf(code)} ({code})</option>{/each}
    </select>
  </label>
{/if}

<style>
  .locale {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 28px;
    padding: 0 6px;
    border-radius: var(--ui-radius-sm, 4px);
    color: var(--ui-text-2, inherit);
  }

  .locale:hover {
    background: var(--ui-input, transparent);
    color: var(--ui-text, inherit);
  }

  select {
    max-width: 150px;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: var(--ui-text-sm, 12px);
    cursor: pointer;
    outline: none;
  }

  select option {
    color: #1f1f1f;
  }
</style>
