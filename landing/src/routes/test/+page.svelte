<script lang="ts">
  import {
    AGENT_TEST_CLOUD_URL,
    AGENT_TEST_CTA,
    AGENT_TEST_DEV,
    AGENT_TEST_HERO,
    AGENT_TEST_META,
    AGENT_TEST_OUTCOMES,
    AGENT_TEST_PLACES,
    AGENT_TEST_PLACES_HEADING,
    AGENT_TEST_PROMPT,
    AGENT_TEST_PROOF,
    AGENT_TEST_SIGN_IN_URL,
    AGENT_TEST_STEPS,
    AGENT_TEST_VIDEO,
    AGENT_TEST_VISITORS,
    AGENT_TEST_VISITORS_NOTE,
    CLAUDE_WEB_PROMPT_URL,
    PLUGIN_INSTALL_URL
  } from '$lib/site/agent-test';
  import CopyPrompt from '$lib/site/agent-test/CopyPrompt.svelte';
  import PixelFace from '$lib/site/agent-test/PixelFace.svelte';
  import { eventAttrs } from '$lib/site/analytics/attrs';

  const BADGES = { works: 'works today', soon: 'coming soon', invite: 'invite only' } as const;
  const { contrast, taps } = AGENT_TEST_PROOF;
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
        <a class="primary" href="#run">{AGENT_TEST_HERO.cta}</a>
      </div>
      <video class="film" src={AGENT_TEST_VIDEO.src} poster={AGENT_TEST_VIDEO.poster} aria-label={AGENT_TEST_VIDEO.label} autoplay muted loop playsinline preload="metadata"></video>
    </section>

    <section class="block">
      <div class="cards three">
        {#each AGENT_TEST_OUTCOMES as outcome (outcome.number)}
          <div class="card">
            <p class="big">{outcome.number}</p>
            <h3>{outcome.title}</h3>
            <p>{outcome.body}</p>
          </div>
        {/each}
      </div>
    </section>

    <section class="block">
      <h2>how it works</h2>
      <ol class="steps">
        {#each AGENT_TEST_STEPS as step, i (step.title)}
          <li>
            <span class="num">{i + 1}</span>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </li>
        {/each}
      </ol>
    </section>

    <section class="block">
      <h2>{AGENT_TEST_PROOF.heading}</h2>
      <p class="sub">{AGENT_TEST_PROOF.lead}</p>
      <div class="cards two">
        <div class="card">
          <div class="demo">
            <span class="chip">sign in</span>
            <span class="chip">Start free</span>
          </div>
          <p class="stat">{contrast.measured} <span class="of">needs {contrast.needed}</span></p>
          <h3>{contrast.title}</h3>
          <p>{contrast.body}</p>
        </div>
        <div class="card">
          <div class="bars" role="img" aria-label="Tap target heights in pixels against the 32 pixel minimum">
            {#each taps.items as item (item.label)}
              <div class="bar-col">
                <div class="bar" style:height="{item.px * 4}px"></div>
                <span class="px">{item.px}px</span>
                <span class="tag">{item.label}</span>
              </div>
            {/each}
            <div class="min" style:bottom="{taps.needed * 4 + 44}px"><span>{taps.needed}px needed</span></div>
          </div>
          <h3>{taps.title}</h3>
          <p>{taps.body}</p>
        </div>
      </div>
      <p class="small">{AGENT_TEST_PROOF.note}</p>
    </section>

    <section class="block">
      <h2>the ai visitors</h2>
      <div class="cards three">
        {#each AGENT_TEST_VISITORS as visitor (visitor.name)}
          <div class="card visitor">
            <PixelFace face={visitor.face} />
            <h3>{visitor.name}</h3>
            <p>{visitor.role}</p>
            <p class="small">{visitor.device}</p>
          </div>
        {/each}
      </div>
      <p class="small">{AGENT_TEST_VISITORS_NOTE}</p>
    </section>

    <section class="block" id="run">
      <h2>{AGENT_TEST_PLACES_HEADING}</h2>
      <div class="cards three">
        {#each AGENT_TEST_PLACES as place (place.title)}
          <div class="card">
            <span class="badge {place.status}">{BADGES[place.status]}</span>
            <h3>{place.title}</h3>
            <p>{place.body}</p>
            <p class="small">{place.note}</p>
            <div class="slot">
              {#if place.status === 'works'}
                <a class="ghost" href="#developer">see how</a>
              {:else if place.status === 'soon'}
                <a class="quiet" href={CLAUDE_WEB_PROMPT_URL} rel="noopener">try the prompt in Claude on the web →</a>
              {:else}
                <a class="ghost" href={AGENT_TEST_CLOUD_URL} {...eventAttrs('sign_in_click', { place: 'agent_test_cloud' })}>request access</a>
              {/if}
            </div>
          </div>
        {/each}
      </div>
    </section>

    <section class="block" id="developer">
      <h2>{AGENT_TEST_DEV.heading}</h2>
      <p class="sub">{AGENT_TEST_DEV.lead}</p>
      <pre class="code"><code>{AGENT_TEST_PROMPT}</code></pre>
      <div class="actions">
        <CopyPrompt prompt={AGENT_TEST_PROMPT} place="developer" />
        <a class="ghost" href={PLUGIN_INSTALL_URL}>{AGENT_TEST_DEV.plugin} →</a>
      </div>
    </section>

    <section class="cta">
      <h2>{AGENT_TEST_CTA.heading}</h2>
      <p class="sub">{AGENT_TEST_CTA.lead}</p>
      <div class="actions">
        <a class="primary" href={AGENT_TEST_SIGN_IN_URL} {...eventAttrs('sign_in_click', { place: 'agent_test_cta' })}>sign in</a>
      </div>
    </section>
  </main>
</div>

<style>
  .raised {
    background: #000;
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
    max-width: 15ch;
    font-size: 48px;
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
    padding: 0 22px;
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
    border: 1px solid var(--site-line);
    border-radius: var(--ui-radius-lg, 10px);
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

  .cards,
  .steps {
    display: grid;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .card,
  .steps li {
    display: flex;
    flex-direction: column;
    padding: 24px;
    border: 1px solid var(--site-line);
    border-radius: var(--ui-radius-md, 6px);
    background: #000;
  }

  .card p,
  .steps p {
    margin: 0 0 12px;
    opacity: 0.8;
  }

  .small {
    margin: 16px 0 0;
    font-size: 14px;
    opacity: 0.6;
  }

  .card .small {
    margin: 0 0 12px;
  }

  .slot {
    margin-top: auto;
    padding-top: 12px;
  }

  .big {
    margin: 0;
    font-size: 72px;
    font-weight: 600;
    line-height: 1;
    letter-spacing: -0.06em;
    color: #ff5100;
    opacity: 1;
  }

  .num {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 999px;
    background: #2f6bff;
    color: #fff;
    font-size: 15px;
  }

  .badge {
    align-self: flex-start;
    padding: 4px 10px;
    border: 1px solid #2f6bff;
    border-radius: 999px;
    color: #8fb0ff;
    font-family: 'DM Mono', monospace;
    font-size: 12px;
  }

  .badge.works {
    border-color: #ff5100;
    color: #ff7a33;
  }

  .visitor :global(svg) {
    margin-bottom: 8px;
  }

  .demo {
    display: flex;
    gap: 10px;
    margin-bottom: 24px;
  }

  .chip {
    padding: 10px 20px;
    border-radius: 999px;
    background: #ff5100;
    color: #fff;
  }

  .stat {
    margin: 0;
    font-size: 48px;
    font-weight: 600;
    letter-spacing: -0.05em;
    color: #ff7a33;
    opacity: 1;
  }

  .of {
    font-size: 16px;
    letter-spacing: 0;
    color: #8fb0ff;
  }

  .bars {
    position: relative;
    display: flex;
    align-items: flex-end;
    gap: 20px;
    height: 200px;
    margin-bottom: 24px;
  }

  .bar-col {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    height: 100%;
  }

  .bar {
    width: 36px;
    background: #ff5100;
  }

  .px {
    font-family: 'DM Mono', monospace;
    font-size: 12px;
  }

  .tag {
    font-size: 12px;
    opacity: 0.6;
  }

  .min {
    position: absolute;
    left: 0;
    right: 0;
    border-top: 1px dashed #2f6bff;
  }

  .min span {
    position: absolute;
    right: 0;
    bottom: 2px;
    color: #8fb0ff;
    font-family: 'DM Mono', monospace;
    font-size: 12px;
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
      max-width: 13ch;
      font-size: 96px;
    }

    h2 {
      font-size: 56px;
    }

    .lead {
      font-size: 26px;
    }

    .cards.three,
    .steps {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .cards.two {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
