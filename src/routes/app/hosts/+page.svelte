<script lang="ts">
  import { _ } from 'svelte-i18n';
  import AppHead from '$lib/components/app/AppHead.svelte';
  import SettingsTabs from '$lib/components/settings/SettingsTabs.svelte';
  import Machines from '$lib/components/app/Machines.svelte';

  let { data, form = null } = $props();
</script>

<svelte:head><title>Machines · Feega</title></svelte:head>

<div>
  <AppHead title={$_('app.account.advanced')} lead={$_('app.machines.lead')} />
  <SettingsTabs />
  <Machines machines={data.machines} {form} />
</div>
