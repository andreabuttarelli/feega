<script lang="ts">
  import '$lib/styles/tailwind.css';
  import { page } from '$app/stores';
  import AdminShell from '$lib/components/admin/AdminShell.svelte';
  import AppHead from '$lib/components/app/AppHead.svelte';
  import { AdminSection, CRM_PAGES, activeCrmPage } from '$lib/admin/pages';
  import './crm.css';

  let { children } = $props();

  const title = $derived(`CRM · ${CRM_PAGES.find((entry) => entry.id === activeCrmPage($page.url.pathname))?.label ?? 'Contacts'}`);
</script>

<svelte:head><title>{title} · Feega</title></svelte:head>

<AdminShell pathname={$page.url.pathname} search={$page.url.search} section={AdminSection.Crm}>
  <div data-testid="admin-crm">
    <AppHead {title} />
    {@render children()}
  </div>
</AdminShell>
