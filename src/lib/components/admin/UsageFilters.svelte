
<script lang="ts">
  type Range = { preset: string; from: string; to: string };
  type Field = { name: string; label: string; value: string; options: string[] };

  let { range, fields, label }: { range: Range; fields: Field[]; label: string } = $props();

  const CUSTOM = 'custom';
  const ANY = 'Any';

  const submit = (event: Event) => (event.currentTarget as HTMLSelectElement).form?.requestSubmit();
</script>

<form method="get" class="filters" data-sveltekit-noscroll data-sveltekit-keepfocus aria-label={label}>
  <input type="hidden" name="range" value={range.preset} />
  {#if range.preset === CUSTOM}
    <input type="hidden" name="from" value={range.from} />
    <input type="hidden" name="to" value={range.to} />
  {/if}

  {#each fields as field (field.name)}
    <label class="filter">
      <span class="filter-label">{field.label}</span>
      <select name={field.name} value={field.value} onchange={submit}>
        <option value="">{ANY}</option>
        {#each field.options as option (option)}
          <option value={option}>{option}</option>
        {/each}
      </select>
    </label>
  {/each}
</form>
