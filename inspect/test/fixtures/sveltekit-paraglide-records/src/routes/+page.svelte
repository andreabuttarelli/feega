<script lang="ts">
  import { m } from '$lib/paraglide/messages.js';

  let { data } = $props();

  const typeLabels: Record<string, () => string> = {
    clinic: m.services_type_clinic,
    legal: () => m.services_type_legal()
  };
  const titles = { IT: m.services_title_it, UK: m.services_title_uk };
  let shownTotal = $state(data.services.length);
</script>

<h1>
  <span class="tabular-nums">{shownTotal}</span>
  {titles[data.country]()}
</h1>
<button>
  {typeLabels[data.type]()}
</button>
