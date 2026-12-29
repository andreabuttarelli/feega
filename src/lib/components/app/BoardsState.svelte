<script lang="ts">
  import { _ } from 'svelte-i18n';
  import { GITHUB_SETTINGS_PATH } from '$lib/github-account/status';
  import { DASHBOARD_PATH } from '$lib/app-routes';
  import { LoadState } from '$lib/web-boards/load';

  type Props = { state: Exclude<LoadState, LoadState.Ready> | 'empty'; edit?: string | null };

  let { state, edit = null }: Props = $props();

  const ACTIONS = {
    empty: null,
    [LoadState.NoConnection]: { href: GITHUB_SETTINGS_PATH, label: 'app.boards.connect' },
    [LoadState.NotFound]: { href: DASHBOARD_PATH, label: 'app.boards.back' },
    [LoadState.Failed]: { href: '', label: 'app.boards.retry' }
  };

  const action = $derived(ACTIONS[state]);
</script>

<section class="state" data-testid={`boards-${state}`}>
  <h2>{$_(`app.boards.state.${state}.title`)}</h2>
  <p>{$_(`app.boards.state.${state}.body`)}</p>
  {#if action}
    <a class="go" href={action.href} data-sveltekit-reload>{$_(action.label)}</a>
  {:else if edit}
    <a class="go" href={edit} data-sveltekit-reload>{$_('app.boards.edit')}</a>
  {/if}
</section>

<style>
  .state {
    max-width: 420px;
    margin: 0 auto;
    padding: 64px 16px;
    text-align: center;
  }

  h2 {
    margin: 0;
    font-size: 28px;
    font-weight: var(--sx-w-body);
    letter-spacing: var(--sx-track-title);
    line-height: 1.1;
  }

  p {
    margin: 12px 0 24px;
    font-size: 15px;
    line-height: 1.5;
    color: var(--sx-ink-2);
  }

  .go {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 22px;
    border-radius: 999px;
    background: var(--sx-accent);
    color: #fff;
    font-size: 15px;
    font-weight: 600;
    text-decoration: none;
  }
</style>
