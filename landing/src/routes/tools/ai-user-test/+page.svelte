<script lang="ts">
  import {
    PlaceStatus,
    USER_TEST_APP_JSON_LD,
    USER_TEST_CLAUDE_URL,
    USER_TEST_CLOUD_URL,
    USER_TEST_CTA,
    USER_TEST_FAQ,
    USER_TEST_HERO,
    USER_TEST_META,
    USER_TEST_NOTE,
    USER_TEST_OUTCOMES,
    USER_TEST_PLACES,
    USER_TEST_PLUGIN_URL,
    USER_TEST_PROMPT,
    USER_TEST_PROOF,
    USER_TEST_SIGN_IN_URL,
    USER_TEST_STEPS,
    USER_TEST_VIDEO,
    USER_TEST_VISITORS,
    USER_TEST_VISITORS_NOTE
  } from '$lib/site/tools/user-test';
  import ToolShell from '$lib/site/tools/ToolShell.svelte';
  import CopyField from '$lib/site/tools/user-test/CopyField.svelte';
  import PixelFace from '$lib/site/tools/user-test/PixelFace.svelte';
  import PixelField from '$lib/site/home/PixelField.svelte';
  import Faq from '$lib/site/alternatives/Faq.svelte';
  import { eventAttrs } from '$lib/site/analytics/attrs';
  import { faqJsonLd, script } from '$lib/site/structured-data';

  const { contrast, taps } = USER_TEST_PROOF;
  const BAR_SCALE = 4;
</script>

<svelte:head>
  <title>{USER_TEST_META.title}</title>
  <meta name="description" content={USER_TEST_META.description} />
  <meta property="og:title" content={USER_TEST_META.title} />
  <meta property="og:description" content={USER_TEST_META.description} />
  <meta name="twitter:title" content={USER_TEST_META.title} />
  <meta name="twitter:description" content={USER_TEST_META.description} />
  {@html script(USER_TEST_APP_JSON_LD)}
  {@html faqJsonLd(USER_TEST_FAQ)}
</svelte:head>

<ToolShell>
  <section class="hero">
    <h1 class="site-display">{USER_TEST_HERO.heading}</h1>
    <p class="lead">{USER_TEST_HERO.lead}</p>
    <CopyField prompt={USER_TEST_PROMPT} place="hero" />
    <p class="fine">{USER_TEST_HERO.fine}</p>
  </section>

  <div class="box">
    <PixelField />
    <div class="inset">
      <video class="film" src={USER_TEST_VIDEO.src} poster={USER_TEST_VIDEO.poster} aria-label={USER_TEST_VIDEO.label} autoplay muted loop playsinline preload="metadata"></video>
    </div>
  </div>

  <p class="note">{USER_TEST_NOTE}</p>

  <section class="block">
    <h2 class="site-display">what you get</h2>
    <dl class="rows">
      {#each USER_TEST_OUTCOMES as outcome (outcome.title)}
        <div class="row">
          <dt>{outcome.title}</dt>
          <dd>{outcome.body}</dd>
        </div>
      {/each}
    </dl>
  </section>

  <section class="block">
    <h2 class="site-display">how it works</h2>
    <dl class="rows">
      {#each USER_TEST_STEPS as step (step.title)}
        <div class="row">
          <dt>{step.title}</dt>
          <dd>{step.body}</dd>
        </div>
      {/each}
    </dl>
  </section>

  <section class="block">
    <h2 class="site-display">{USER_TEST_PROOF.heading}</h2>
    <p class="intro">{USER_TEST_PROOF.lead}</p>
    <div class="pair">
      <div class="dark">
        <div class="demo">
          <span class="chip">sign in</span>
          <span class="chip">Start free</span>
        </div>
        <p class="stat">{contrast.measured} <span class="of">needs {contrast.needed}</span></p>
        <h3>{contrast.title}</h3>
        <p>{contrast.body}</p>
      </div>
      <div class="dark">
        <div class="bars" role="img" aria-label="Tap target heights in pixels against the 32 pixel minimum">
          {#each taps.items as item (item.label)}
            <div class="bar-col">
              <div class="bar" style:height="{item.px * BAR_SCALE}px"></div>
              <span class="px">{item.px}px</span>
              <span class="tag">{item.label}</span>
            </div>
          {/each}
          <div class="min" style:bottom="{taps.needed * BAR_SCALE + 44}px"><span>{taps.needed}px needed</span></div>
        </div>
        <h3>{taps.title}</h3>
        <p>{taps.body}</p>
      </div>
    </div>
    <p class="small">{USER_TEST_PROOF.note}</p>
  </section>

  <section class="block">
    <h2 class="site-display">the ai visitors</h2>
    <div class="faces">
      {#each USER_TEST_VISITORS as visitor (visitor.name)}<PixelFace face={visitor.face} />{/each}
    </div>
    <dl class="rows">
      {#each USER_TEST_VISITORS as visitor (visitor.name)}
        <div class="row">
          <dt>{visitor.name}</dt>
          <dd>{visitor.role}, {visitor.device}</dd>
        </div>
      {/each}
    </dl>
    <p class="small">{USER_TEST_VISITORS_NOTE}</p>
  </section>

  <section class="block" id="run">
    <h2 class="site-display">where it runs</h2>
    <ul class="rows">
      {#each USER_TEST_PLACES as place (place.title)}
        <li class="row">
          <div>
            <span class="badge" class:live={place.status === PlaceStatus.Works}>{place.status}</span>
            <b>{place.title}</b>
          </div>
          <div>
            <p>{place.body} {place.note}</p>
            {#if place.status === PlaceStatus.Soon}
              <a class="quiet" href={USER_TEST_CLAUDE_URL} rel="noopener">try the prompt in Claude on the web</a>
            {:else if place.status === PlaceStatus.Invite}
              <a class="quiet" href={USER_TEST_CLOUD_URL} {...eventAttrs('sign_in_click', { place: 'user_test_cloud' })}>request access</a>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  </section>

  <section class="block" id="developer">
    <h2 class="site-display">for your developer</h2>
    <p class="intro">Paste this into Claude Code, Cursor or Codex, in the folder of your site. It sets everything up and runs the test.</p>
    <pre class="code"><code>{USER_TEST_PROMPT}</code></pre>
    <p class="actions"><a class="ghost" href={USER_TEST_PLUGIN_URL}>get the Feega plugin</a></p>
  </section>

  <section class="block">
    <h2 class="site-display">questions</h2>
    <Faq items={USER_TEST_FAQ} />
  </section>

  <section class="block hero">
    <h2 class="site-display">{USER_TEST_CTA.heading}</h2>
    <p class="lead">{USER_TEST_CTA.lead}</p>
    <p class="cta"><a class="primary" href={USER_TEST_SIGN_IN_URL} {...eventAttrs('sign_in_click', { place: 'user_test_cta' })}>{USER_TEST_CTA.label}</a></p>
  </section>
</ToolShell>

<style>
  .inset {
    position: relative;
    padding: 24px;
  }

  .film {
    display: block;
    width: 100%;
    max-width: 960px;
    margin: 0 auto;
    border-radius: 14px;
    background: #000;
  }

  .note {
    margin: 28px 0 0;
    text-align: center;
    color: rgb(255 255 255 / 0.6);
  }

  .intro {
    max-width: 640px;
    margin: 0 0 24px;
    color: rgb(255 255 255 / 0.6);
  }

  .rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: grid;
    gap: 6px;
    padding: 18px 0;
    border-bottom: 1px solid rgb(255 255 255 / 0.12);
  }

  .row dt,
  .row b {
    font-size: 18px;
    font-weight: 500;
  }

  .row dd,
  .row p {
    margin: 0;
    max-width: 60ch;
    color: rgb(255 255 255 / 0.65);
  }

  .faces {
    display: flex;
    gap: 16px;
    margin-bottom: 8px;
  }

  .pair {
    display: grid;
    gap: 12px;
  }

  .dark {
    display: flex;
    flex-direction: column;
    padding: 28px;
    border-radius: 16px;
    background: #0d0d0d;
  }

  .dark h3 {
    margin: 12px 0 8px;
    font-size: 20px;
    font-weight: 500;
  }

  .dark p {
    margin: 0;
    color: rgb(255 255 255 / 0.65);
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

  .dark .stat {
    margin: 0;
    font-size: 44px;
    letter-spacing: -0.04em;
    color: #ff7a33;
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
    font-family: 'Fragment Mono', monospace;
    font-size: 12px;
  }

  .tag {
    font-size: 12px;
    color: rgb(255 255 255 / 0.6);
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
    font-family: 'Fragment Mono', monospace;
    font-size: 12px;
  }

  .small {
    margin: 16px 0 0;
    font-size: 14px;
    color: rgb(255 255 255 / 0.55);
  }

  .badge {
    display: inline-block;
    margin-right: 10px;
    padding: 2px 10px;
    border: 1px solid #2f6bff;
    border-radius: 999px;
    color: #8fb0ff;
    font-family: 'Fragment Mono', monospace;
    font-size: 12px;
    font-weight: 400;
  }

  .badge.live {
    border-color: #ff5100;
    color: #ff7a33;
  }

  .quiet {
    display: inline-block;
    margin-top: 8px;
    color: #8fb0ff;
  }

  .code {
    margin: 0 0 20px;
    padding: 20px;
    overflow-x: auto;
    border-radius: 16px;
    background: #0d0d0d;
    font-family: 'Fragment Mono', monospace;
    font-size: 14px;
    line-height: 1.6;
    white-space: pre-wrap;
  }

  .actions,
  .cta {
    margin: 28px 0 0;
  }

  .block :global(.faq details) {
    padding: 16px 0;
    border-bottom: 1px solid rgb(255 255 255 / 0.12);
  }

  .block :global(.faq summary) {
    cursor: pointer;
    font-size: 18px;
  }

  .block :global(.faq p) {
    margin: 10px 0 0;
    max-width: 70ch;
    color: rgb(255 255 255 / 0.65);
  }

  @media (min-width: 810px) {
    .row {
      grid-template-columns: 280px 1fr;
      gap: 32px;
    }

    .pair {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 809.98px) {
    .inset {
      padding: 12px;
    }
  }
</style>
