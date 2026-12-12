<script lang="ts">
  import {
    AGENT_TEST_CLOUD_URL,
    AGENT_TEST_HERO,
    AGENT_TEST_META,
    AGENT_TEST_PLACES,
    AGENT_TEST_PROMPT,
    AGENT_TEST_PROMPT_STEP,
    AGENT_TEST_PROOF,
    AGENT_TEST_SIGN_IN_URL,
    AGENT_TEST_VIDEO,
    CLAUDE_WEB_PROMPT_URL,
    PLUGIN_INSTALL_URL,
    SKILL_NAME
  } from '$lib/site/agent-test';
  import CopyPrompt from '$lib/site/agent-test/CopyPrompt.svelte';
  import { eventAttrs } from '$lib/site/analytics/attrs';

  const BADGES = { works: 'works today', soon: 'coming soon', invite: 'invite only' } as const;
</script>

<svelte:head>
  <title>{AGENT_TEST_META.title}</title>
  <meta name="description" content={AGENT_TEST_META.description} />
  <meta property="og:title" content={AGENT_TEST_META.title} />
  <meta property="og:description" content={AGENT_TEST_META.description} />
  <meta name="twitter:title" content={AGENT_TEST_META.title} />
  <meta name="twitter:description" content={AGENT_TEST_META.description} />
</svelte:head>

<div class="raised">
  <main class="page site-wide">
    <section class="hero">
      <p class="eyebrow">{AGENT_TEST_HERO.eyebrow}</p>
      <h1>{AGENT_TEST_HERO.heading}</h1>
      <p class="lead">{AGENT_TEST_HERO.lead}</p>
      <div class="actions">
        <a class="primary" href="#prompt">get the prompt</a>
        <a class="ghost" href={AGENT_TEST_SIGN_IN_URL} {...eventAttrs('sign_in_click', { place: 'agent_test_hero' })}>sign in</a>
      </div>
      <video class="film" src={AGENT_TEST_VIDEO.src} poster={AGENT_TEST_VIDEO.poster} aria-label={AGENT_TEST_VIDEO.label} autoplay muted loop playsinline preload="metadata"></video>
    </section>

    <section class="block" id="prompt">
      <h2>{AGENT_TEST_PROMPT_STEP.heading}</h2>
      <p class="sub">{AGENT_TEST_PROMPT_STEP.lead}</p>
      <pre class="code"><code>{AGENT_TEST_PROMPT}</code></pre>
      <div class="actions">
        <CopyPrompt prompt={AGENT_TEST_PROMPT} place="main" />
        <a class="ghost" href={PLUGIN_INSTALL_URL}>install the plugin with the {SKILL_NAME} skill →</a>
      </div>
    </section>

    <section class="block">
      <h2>where it runs</h2>
      <div class="cards">
        {#each AGENT_TEST_PLACES as place (place.title)}
          <div class="card">
            <span class="badge {place.status}">{BADGES[place.status]}</span>
            <h3>{place.title}</h3>
            <p>{place.body}</p>
            <p class="small">{place.note}</p>
            <div class="slot">
              {#if place.status === 'works'}
                <CopyPrompt prompt={AGENT_TEST_PROMPT} place="machine" />
              {:else if place.status === 'soon'}
                <a class="quiet" href={CLAUDE_WEB_PROMPT_URL} rel="noopener">pre-fill the prompt in Claude Code on the web →</a>
              {:else}
                <a class="ghost" href={AGENT_TEST_CLOUD_URL} {...eventAttrs('sign_in_click', { place: 'agent_test_cloud' })}>request access</a>
              {/if}
            </div>
          </div>
        {/each}
      </div>
    </section>

    <section class="block">
      <h2>{AGENT_TEST_PROOF.heading}</h2>
      <p class="sub">{AGENT_TEST_PROOF.lead}</p>
      <div class="cards two">
        {#each AGENT_TEST_PROOF.findings as finding (finding.title)}
          <div class="card">
            <p class="stat">{finding.stat}</p>
            <h3>{finding.title}</h3>
            <p>{finding.body}</p>
          </div>
        {/each}
      </div>
      <p class="small">{AGENT_TEST_PROOF.note}</p>
    </section>

    <section class="cta">
      <h2>sign in to unlock Feega Cloud</h2>
      <p class="sub">Signing in is optional. The editor and the tests on your machine work without an account.</p>
      <div class="actions">
        <a class="primary" href={AGENT_TEST_SIGN_IN_URL} {...eventAttrs('sign_in_click', { place: 'agent_test_cta' })}>sign in</a>
      </div>
    </section>
  </main>
</div>

<style>
  .raised {
    background: var(--site-raised);
  }

  .page {
    padding: 140px 12px var(--site-section);
    color: var(--site-ink);
    font-size: 16px;
    line-height: 1.45;
  }

  a {
    color: inherit;
  }

  .eyebrow {
    margin: 0 0 16px;
    font-family: 'DM Mono', monospace;
    font-size: 13px;
    color: #ff5100;
  }

  h1 {
    margin: 0;
    max-width: 14ch;
    font-size: 56px;
    font-weight: 600;
    line-height: 0.98;
    letter-spacing: -0.05em;
  }

  h2 {
    margin: 0 0 20px;
    font-size: 36px;
    font-weight: 600;
    line-height: 1;
    letter-spacing: -0.045em;
  }

  h3 {
    margin: 12px 0 8px;
    font-size: 22px;
    font-weight: 600;
    letter-spacing: -0.03em;
  }

  .lead,
  .sub {
    max-width: 640px;
    margin: 24px 0 28px;
    font-size: 20px;
    line-height: 1.35;
    opacity: 0.75;
  }

  .sub {
    margin-top: 0;
    font-size: 18px;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin-bottom: 48px;
  }

  .primary,
  .ghost {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 20px;
    border-radius: 999px;
    text-decoration: none;
    letter-spacing: -0.02em;
  }

  .primary {
    background: #ff5100;
    color: #000;
    font-weight: 600;
  }

  .ghost {
    border: 1px solid #2f6bff;
    color: #8fb0ff;
  }

  .quiet {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: #8fb0ff;
    text-decoration: none;
  }

  .film {
    display: block;
    width: 100%;
    border-radius: var(--ui-radius-md, 6px);
    background: #000;
  }

  .block {
    margin-top: 112px;
  }

  .code {
    margin: 0 0 20px;
    padding: 20px;
    border: 1px solid var(--site-line);
    border-radius: var(--ui-radius-md, 6px);
    background: #000;
    overflow-x: auto;
    font-family: 'DM Mono', monospace;
    font-size: 14px;
    line-height: 1.6;
    white-space: pre-wrap;
  }

  .cards {
    display: grid;
    gap: 12px;
  }

  .card {
    display: flex;
    flex-direction: column;
    padding: 24px;
    border: 1px solid var(--site-line);
    border-radius: var(--ui-radius-md, 6px);
    background: #000;
  }

  .card p {
    margin: 0 0 12px;
    opacity: 0.8;
  }

  .small {
    font-size: 14px;
    opacity: 0.6;
  }

  .slot {
    margin-top: auto;
    padding-top: 12px;
  }

  .badge {
    align-self: flex-start;
    padding: 4px 10px;
    border-radius: 999px;
    border: 1px solid #2f6bff;
    color: #8fb0ff;
    font-family: 'DM Mono', monospace;
    font-size: 12px;
  }

  .badge.works {
    border-color: #ff5100;
    color: #ff7a33;
  }

  .stat {
    margin: 0;
    font-size: 40px;
    font-weight: 600;
    letter-spacing: -0.04em;
    color: #ff7a33;
    opacity: 1;
  }

  .cta {
    margin-top: 112px;
    text-align: center;
  }

  .cta .sub {
    margin-inline: auto;
  }

  .cta .actions {
    justify-content: center;
    margin-bottom: 0;
  }

  @media (min-width: 810px) {
    .page {
      padding: 160px 0 var(--site-section);
      font-size: 18px;
    }

    h1 {
      max-width: 12ch;
      font-size: 96px;
    }

    h2 {
      font-size: 56px;
    }

    .lead {
      font-size: 26px;
    }

    .cards {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .cards.two {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
