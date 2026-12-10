<script lang="ts">
  import '$lib/styles/tailwind.css';
  import { navigating, page } from '$app/stores';
  import AdminShell from '$lib/components/admin/AdminShell.svelte';
  import StatsHeader from '$lib/components/admin/StatsHeader.svelte';
  import { ADMIN_PAGES, activeAdminPage } from '$lib/admin/pages';

  let { data, children } = $props();

  const RANGE_PARAMS = ['range', 'from', 'to'];
  const keep = $derived(
    [...$page.url.searchParams]
      .filter(([name]) => !RANGE_PARAMS.includes(name))
      .map(([name, value]) => `${name}=${encodeURIComponent(value).replace(/%2C/g, ',')}`)
      .join('&')
  );
  const current = $derived(ADMIN_PAGES.find((entry) => entry.id === activeAdminPage($page.url.pathname)));
</script>

<svelte:head><title>{current?.label ?? 'Stats'} · Feega</title></svelte:head>

<AdminShell pathname={$page.url.pathname} search={$page.url.search}>
  <div data-testid="admin-stats">
    <StatsHeader title={current?.label ?? 'Stats'} range={data.range} ranged={current?.ranged ?? false} {keep} internal={$page.data.internal ?? null} />
    <div class="body" class:loading={$navigating !== null} aria-busy={$navigating !== null}>
      {@render children()}
    </div>
  </div>
</AdminShell>

<style>
  .body {
    transition: opacity 0.15s ease;
  }

  .body.loading {
    opacity: 0.55;
  }
</style>
