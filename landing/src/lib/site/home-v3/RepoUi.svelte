<script lang="ts">
  import { COLOR_ICONS } from './brand-icons';
  import { GITHUB_URL } from '../links';
  import { starCta } from '../install';
  import { eventAttrs } from '../analytics/attrs';
  import Icon from './Icon.svelte';

  const RunMode = {
    Local: 'local',
    SelfHost: 'selfhost'
  } as const;
  type RunMode = (typeof RunMode)[keyof typeof RunMode];

  let mode = $state<RunMode>(RunMode.Local);
</script>

<div class="bleed">
  <div class="term" aria-label="Local-first terminal and open source repository">
    <div class="top">
      <div class="tabs">
        <button type="button" class:on={mode === RunMode.Local} onclick={() => (mode = RunMode.Local)}>local · npx</button>
        <button type="button" class:on={mode === RunMode.SelfHost} onclick={() => (mode = RunMode.SelfHost)}>self-host · docker</button>
      </div>

      <a class="star" href={starCta.href} {...eventAttrs('github_click', { place: 'bento_open_source_star' })}>
        <span class="gh">{@html COLOR_ICONS.GitHub}</span>
        <Icon name="star" size={12} />
        <span>Star</span>
      </a>
    </div>

    <div class="body">
      <div class="repo-row">
        <a href={GITHUB_URL} {...eventAttrs('github_click', { place: 'bento_open_source' })}>andreabuttarelli/feega</a>
        <span class="lic">Apache-2.0</span>
        <span class="lic">public</span>
      </div>

      {#if mode === RunMode.Local}
        <pre class="lines"><code><span class="p">$</span> npx feega
<span class="ok">✓</span> attached to ./my-app (SvelteKit + Tailwind)
<span class="ok">✓</span> editor live at <span class="hl">http://localhost:4173</span>
<span class="dim">· local-first · edits write directly to your repo</span></code></pre>
      {:else}
        <pre class="lines"><code><span class="p">$</span> docker compose up -d feega-relay
<span class="ok">✓</span> self-hosted relay online on <span class="hl">:8443 (TLS)</span>
<span class="ok">✓</span> E2E keys stay on your infrastructure
<span class="dim">· zero lock-in · host on Fly, Railway, or bare metal</span></code></pre>
      {/if}
    </div>
  </div>
</div>

<style>
  .bleed {
    display: grid;
    padding: 4px 0 0 22px;
    overflow: hidden;
  }

  .term {
    display: grid;
    grid-template-rows: auto 1fr;
    width: calc(100% + 48px);
    min-height: calc(100% + 18px);
    overflow: hidden;
    border-radius: 12px 0 0 0;
    background: #181818;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);
    color: var(--site-ink);
    font-family: var(--sx-font);
  }

  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 9px 62px 9px 12px;
    background: #1f1f1f;
  }

  .tabs {
    display: flex;
    gap: 4px;
  }

  .tabs button {
    padding: 4px 9px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: rgba(240, 238, 233, 0.5);
    font-size: 11px;
    cursor: pointer;
  }

  .tabs button.on {
    background: #2b2b2b;
    color: var(--site-ink);
  }

  .star {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 10px;
    border-radius: 999px;
    background: #262626;
    color: var(--site-ink);
    font-size: 11px;
    text-decoration: none;
    transition: background 0.15s ease;
  }

  .star:hover {
    background: #ff5100;
    color: #fff;
  }

  .gh {
    display: inline-flex;
    width: 13px;
    height: 13px;
  }

  .gh :global(svg) {
    width: 13px;
    height: 13px;
  }

  .body {
    display: grid;
    align-content: start;
    gap: 12px;
    padding: 14px 60px 18px 16px;
  }

  .repo-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 7px;
  }

  .repo-row a {
    font-size: 12px;
    color: #ff8a57;
    text-decoration: none;
  }

  .repo-row a:hover {
    text-decoration: underline;
  }

  .lic {
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    font-size: 10px;
    color: rgba(240, 238, 233, 0.6);
  }

  .lines {
    margin: 0;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 11.5px;
    line-height: 1.75;
    color: var(--site-ink);
    white-space: pre-wrap;
  }

  .p {
    color: #ff5100;
    font-weight: 700;
  }

  .ok {
    color: #4ade80;
  }

  .hl {
    color: #8ab0ff;
  }

  .dim {
    color: rgba(240, 238, 233, 0.45);
  }

  @media (min-width: 900px) {
    .bleed {
      padding: 4px 0 0 26px;
    }
  }
</style>
