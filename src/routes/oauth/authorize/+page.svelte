<script lang="ts">
  import '../../../../packages/site-theme/tokens.css';
  import FeegaMark from '$lib/components/FeegaMark.svelte';
  import { HOME_PATH } from '$lib/home-path';

  let { data, form } = $props();
</script>

<svelte:head><title>Connect {data.clientName || 'an app'} — Feega</title></svelte:head>

<main class="page">
  <a class="brand" href={HOME_PATH}>
    <FeegaMark size={22} />
    <span>feega</span>
  </a>

  <section class="card">
    {#if data.failure}
      <h1>Cannot connect</h1>
      <p class="lead">{data.failure}</p>
      <a class="pill ghost" href={HOME_PATH}>back to Feega</a>
    {:else}
      <p class="who">{data.email}</p>
      <h1>Connect {data.clientName} to Feega</h1>
      <p class="lead">{data.clientName} will act as you, with the same access as your account.</p>
      <ul class="grants">
        <li>See the projects of your teams</li>
        <li>Read files from their GitHub repos</li>
        <li>Commit edits to the project's branch</li>
        <li>See the selection and changes of a session you have open</li>
      </ul>

      {#if form?.error}
        <p class="notice" role="alert">{form.error}</p>
      {/if}

      <form method="POST" class="stack">
        {#each Object.entries(data.fields) as [name, value]}
          <input type="hidden" {name} {value} />
        {/each}
        <button class="pill solid" type="submit" formaction="?/allow">allow</button>
        <button class="pill ghost" type="submit" formaction="?/deny">cancel</button>
      </form>
    {/if}
  </section>
</main>

<style>
  .page {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--sx-s6);
    padding: var(--sx-s5) var(--sx-gutter);
    background: var(--sx-bg);
    color: var(--sx-ink);
    font-family: var(--sx-font);
    font-weight: var(--sx-w-body);
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: var(--sx-s2);
    color: #fff;
    font-size: 22px;
    letter-spacing: -0.04em;
    text-decoration: none;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--sx-s3);
    width: 100%;
    max-width: 440px;
    padding: var(--sx-s6);
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--sx-grey-1);
  }

  .who {
    align-self: flex-start;
    margin: 0;
    padding: 4px 12px;
    border-radius: 999px;
    background: var(--sx-pill);
    color: var(--sx-ink-2);
    font-family: var(--sx-mono);
    font-size: var(--sx-fs-mono);
    overflow-wrap: anywhere;
  }

  h1 {
    margin: var(--sx-s2) 0 0;
    color: #fff;
    font-family: inherit;
    font-size: var(--sx-fs-h2);
    font-weight: var(--sx-w-title);
    line-height: 1.05;
    letter-spacing: var(--sx-track-title);
  }

  .lead,
  .notice {
    margin: 0;
    color: var(--sx-ink-2);
    font-size: var(--sx-fs-small);
    line-height: 1.55;
  }

  .notice {
    padding: var(--sx-s3) var(--sx-s4);
    border-radius: var(--sx-radius-md);
    background: var(--sx-tint-accent);
    color: var(--sx-ink);
  }

  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--sx-s2);
    margin-top: var(--sx-s2);
  }

  .grants {
    margin: 0;
    padding-left: var(--sx-s5);
    color: var(--sx-ink-2);
    font-size: var(--sx-fs-small);
    line-height: 1.7;
  }

  .pill {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 48px;
    padding: 0 26px;
    border: 1px solid transparent;
    border-radius: 999px;
    font: inherit;
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.02em;
    text-decoration: none;
    cursor: pointer;
  }

  .solid {
    background: #fff;
    color: #000;
  }

  .ghost {
    border-color: rgb(255 255 255 / 0.3);
    background: transparent;
    color: #fff;
  }

  .pill:focus-visible {
    outline: 2px solid var(--sx-accent);
    outline-offset: 2px;
  }
</style>
