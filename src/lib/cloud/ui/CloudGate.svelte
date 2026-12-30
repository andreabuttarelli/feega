<script lang="ts">
  import { _ } from 'svelte-i18n';
  import AppHead from '$lib/components/app/AppHead.svelte';
  import { cloudFromAny } from '$lib/cloud-from';
  import { CloudAccess, VmPhase } from '../access';

  let { access, editors, reload }: { access: CloudAccess; editors: number; reload: string } = $props();
</script>

{#if access === CloudAccess.SeatsRequired}
  <AppHead title={$_('app.cloud.gate.seatsTitle')} />
  <section class="fd-card" data-testid="cloud-seats-required">
    <p>{$_('app.cloud.gate.seatsBody', { values: { editors, price: cloudFromAny() } })}</p>
    <p>{$_('app.cloud.gate.seatsAsk')}</p>
  </section>
{:else}
  <AppHead title={$_('app.cloud.picker.title')} />
  <section class="fd-card">
    <p data-testid="cloud-vm-phase">{VmPhase.NotIsolated}</p>
    <a class="fd-pill primary" href={reload} data-sveltekit-reload>{$_('app.cloud.gate.reload')}</a>
  </section>
{/if}
