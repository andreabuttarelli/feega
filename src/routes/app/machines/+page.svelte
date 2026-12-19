<script lang="ts">
  import { _ } from 'svelte-i18n';
  import AppHead from '$lib/components/app/AppHead.svelte';
  import Machines from '$lib/components/app/Machines.svelte';

  let { data, form = null } = $props();
</script>

<svelte:head><title>Machines · Feega</title></svelte:head>

<div>
  <AppHead title={$_('app.machines.title')} lead={$_('app.machines.lead')} />
  <Machines machines={data.machines} {form} />
</div>
