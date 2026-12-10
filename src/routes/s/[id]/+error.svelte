<script lang="ts">
  import { page } from '$app/state';
  import FeegaMark from '$lib/components/FeegaMark.svelte';
  import Wordmark from '$lib/components/app/Wordmark.svelte';
</script>

<svelte:head>
  <title>Feega</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<main class="gone">
  <a class="lockup" href="/" aria-label="feega"><FeegaMark size={24} /><Wordmark /></a>
  <h1 data-testid="link-gone">{page.error?.message}</h1>
  <a class="home" href="/">Go to Feega</a>
</main>

<style>
  .gone {
    min-height: 100dvh;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: var(--ui-space-4);
    padding: var(--ui-space-4);
    box-sizing: border-box;
    background: var(--ui-app);
    color: var(--ui-text);
    text-align: center;
  }
  .lockup {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    text-decoration: none;
    line-height: 1;
    --wordmark-size: 22px;
  }
  h1 {
    margin: 0;
    font-size: var(--ui-text-xl, 20px);
    font-weight: var(--ui-weight-medium);
  }
  .home {
    color: var(--ui-text-secondary);
    font-size: 14px;
  }
</style>
