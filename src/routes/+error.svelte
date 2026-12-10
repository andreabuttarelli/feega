<script lang="ts">
  import '../../packages/desktop-ui/tokens.css';
  import { page } from '$app/state';
  import { ErrorAction, errorId, errorView } from '$lib/error-copy';

  const WALL_CELLS = Array.from({ length: 36 }, (_, i) => i);

  const status = $derived(page.status);
  const loggedIn = $derived(Boolean(page.data?.session));
  const view = $derived(errorView(status, loggedIn));
  const reference = $derived(errorId(status, page.error?.errorId));
</script>

<svelte:head>
  <title>{view.title} · Feega</title>
  <meta name="robots" content="noindex" />
  <meta name="color-scheme" content="dark" />
</svelte:head>

<main class="err-page">
  <div class="err-wall" aria-hidden="true">
    {#each WALL_CELLS as cell (cell)}
      <span>{status}</span>
    {/each}
  </div>

  <div class="err-card">
    <p class="err-code">{status}</p>
    <h1>{view.title}</h1>
    <p class="err-body">{view.body}</p>
    <div class="err-acts">
      {#each view.actions as button, index (button.label)}
        {#if button.action === ErrorAction.Retry}
          <button class="err-btn" class:err-btn-primary={index === 0} onclick={() => location.reload()}>{button.label}</button>
        {:else}
          <a class="err-btn" class:err-btn-primary={index === 0} href={button.href}>{button.label}</a>
        {/if}
      {/each}
    </div>
    {#if reference}
      <p class="err-ref">ref {reference}</p>
    {/if}
  </div>
</main>

<style>
  .err-page {
    position: relative;
    min-height: 100dvh;
    display: grid;
    place-items: center;
    overflow: hidden;
    padding: 40px 16px;
    background: var(--sx-bg);
    color: var(--sx-ink);
    font-family: var(--sx-font);
  }
  .err-wall {
    position: absolute;
    inset: 0;
    display: grid;
    grid-template-columns: repeat(6, auto);
    grid-auto-rows: 1fr;
    justify-content: space-between;
    align-content: space-between;
    padding: 16px;
    font-size: 44px;
    line-height: 0.9;
    letter-spacing: -0.04em;
    color: var(--sx-grey-3);
    opacity: 0.55;
    pointer-events: none;
    user-select: none;
    mask-image: radial-gradient(ellipse at center, transparent 30%, #000 85%);
  }
  .err-wall span {
    align-self: center;
  }
  .err-card {
    position: relative;
    width: 100%;
    max-width: 560px;
    text-align: center;
  }
  .err-code {
    margin-bottom: 12px;
    font-family: var(--sx-mono);
    font-size: 11px;
    letter-spacing: 0.08em;
    color: var(--sx-ink-3);
  }
  h1 {
    font-size: clamp(40px, 4.5vw, 72px);
    font-weight: var(--sx-w-title);
    line-height: 0.95;
    letter-spacing: -0.04em;
    text-transform: lowercase;
    text-wrap: balance;
  }
  .err-body {
    margin: 16px auto 0;
    max-width: 36ch;
    font-size: 14px;
    line-height: 1.45;
    color: var(--sx-ink-2);
    text-wrap: pretty;
  }
  .err-acts {
    margin-top: 24px;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: center;
  }
  .err-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 38px;
    padding: 0 18px;
    border: 0;
    border-radius: 999px;
    background: var(--sx-pill);
    color: var(--sx-ink);
    font: inherit;
    font-size: 14px;
    text-decoration: none;
    cursor: pointer;
  }
  .err-btn:hover {
    background: var(--sx-hover);
  }
  .err-btn:focus-visible {
    outline: 2px solid var(--sx-accent);
    outline-offset: 2px;
  }
  .err-btn-primary {
    background: var(--sx-accent);
    color: var(--sx-bg);
  }
  .err-btn-primary:hover {
    background: var(--sx-accent-soft);
  }
  .err-ref {
    margin-top: 24px;
    font-family: var(--sx-mono);
    font-size: 11px;
    letter-spacing: 0.04em;
    color: var(--sx-ink-3);
  }
  @media (max-width: 1199px) {
    .err-wall {
      font-size: 28px;
    }
  }
  @media (max-width: 480px) {
    .err-wall {
      grid-template-columns: repeat(3, auto);
    }
    .err-btn {
      flex: 1 1 100%;
    }
  }
</style>
