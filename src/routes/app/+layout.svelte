<script lang="ts">
  import '$lib/styles/tailwind.css';
  import { page } from '$app/stores';
  import AppShell from '$lib/components/app/AppShell.svelte';
  import ConfirmNotice from '$lib/components/app/ConfirmNotice.svelte';
  import { isEditorPath } from '$lib/projects/paths';
  import { isAdminPath } from '$lib/admin/pages';
  import { _ } from 'svelte-i18n';
  import { NAV_ITEMS, phoneTitleOf } from '$lib/app/nav';
  import { DASHBOARD_PATH } from '$lib/settings/paths';

  let { data, children } = $props();

  const headerItem = $derived(phoneTitleOf($page.url.pathname));
  const headerTitle = $derived(headerItem ? $_(NAV_ITEMS.find((item) => item.id === headerItem)?.labelKey ?? '') : null);
  const bare = $derived(isEditorPath($page.url.pathname, $page.url.search));
</script>

{#if isAdminPath($page.url.pathname)}
  {@render children()}
{:else if bare}
  <div class="fd bare">
    <div class="stack">{@render children()}</div>
  </div>
{:else}
  <AppShell profile={data.profile} org={data.org} workspaces={data.workspaces} pathname={$page.url.pathname} home={$page.url.pathname === DASHBOARD_PATH} phoneTitle={headerTitle} locked={$page.data.subscribed === false && !$page.data.projects?.length}>
    {#if data.emailUnproven}
      <ConfirmNotice />
    {/if}
    {@render children()}
  </AppShell>
{/if}

<style>
  .bare {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 100dvh;
    padding: 40px;
    background: var(--fd-app);
  }

  .stack {
    width: min(640px, 100%);
  }
</style>
