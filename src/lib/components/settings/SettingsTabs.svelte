<script lang="ts">
  import { page } from '$app/stores';
  import { _ } from 'svelte-i18n';
  import { MACHINES_PATH } from '$lib/app/nav';
  import { SETTINGS_NAV, SETTINGS_SECTIONS } from '$lib/components/settings/platforms';

  const MACHINES_SEGMENT = '/hosts';
  const path = $derived($page.url.pathname.replace(/\/$/, ''));
  const activeSection = $derived(SETTINGS_SECTIONS.find((s) => path.endsWith(`/settings/${s.path}`))?.path ?? '');
</script>

<nav class="tabs" aria-label={$_('app.nav.settings')}>
  {#each SETTINGS_NAV as entry (entry.section)}
    <a href={entry.href} aria-current={entry.section === activeSection ? 'page' : undefined}>{$_(entry.labelKey)}</a>
  {/each}
  <a href={MACHINES_PATH} aria-current={path.endsWith(MACHINES_SEGMENT) ? 'page' : undefined}>{$_('app.account.advanced')}</a>
</nav>

<style>
  .tabs {
    display: flex;
    gap: var(--ui-space-2);
    margin: 0 0 var(--ui-space-6);
    overflow-x: auto;
  }

  .tabs a {
    padding: 8px 14px;
    border-radius: 999px;
    color: var(--ui-text-secondary);
    text-transform: lowercase;
    text-decoration: none;
    white-space: nowrap;
  }

  .tabs a:hover {
    background: var(--sx-hover);
  }

  .tabs a[aria-current='page'] {
    background: var(--sx-pill);
    color: var(--ui-text);
  }

  @media (max-width: 767.98px) {
    .tabs {
      gap: 2px;
    }

    .tabs a {
      display: grid;
      place-items: center;
      min-height: 44px;
      padding: 0 10px;
    }
  }
</style>
