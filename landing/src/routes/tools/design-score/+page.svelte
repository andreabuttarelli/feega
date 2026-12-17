<script lang="ts">
  import { CATEGORIES_HEADING, DESIGN_SCORE_APP_JSON_LD, DESIGN_SCORE_COMMAND, DESIGN_SCORE_FAQ, DESIGN_SCORE_HERO, DESIGN_SCORE_META, DESIGN_SCORE_REPORT_PATH, MEASURE_HEADING, MEASURE_LEAD, designScorePrompt } from '$lib/site/tools/design-score';
  import ToolShell from '$lib/site/tools/ToolShell.svelte';
  import SlopForm from '$lib/site/tools/SlopForm.svelte';
  import SampleSite from '$lib/site/tools/design-score/SampleSite.svelte';
  import WeightsDonut from '$lib/site/tools/design-score/WeightsDonut.svelte';
  import ProviderRow from '$lib/site/tools/user-test/ProviderRow.svelte';
  import CommandField from '$lib/site/CommandField.svelte';
  import Faq from '$lib/site/alternatives/Faq.svelte';
  import { faqJsonLd, script } from '$lib/site/structured-data';

  const EXAMPLE_URL = 'https://yoursite.com';
</script>

<svelte:head>
  <title>{DESIGN_SCORE_META.title}</title>
  <meta name="description" content={DESIGN_SCORE_META.description} />
  <meta property="og:title" content={DESIGN_SCORE_META.title} />
  <meta property="og:description" content={DESIGN_SCORE_META.description} />
  <meta name="twitter:title" content={DESIGN_SCORE_META.title} />
  <meta name="twitter:description" content={DESIGN_SCORE_META.description} />
  {@html script(DESIGN_SCORE_APP_JSON_LD)}
  {@html faqJsonLd(DESIGN_SCORE_FAQ)}
</svelte:head>

<ToolShell>
  <section class="hero top">
    <h1 class="site-display">how well is your site designed?</h1>
    <p class="lead">{DESIGN_SCORE_HERO.lead}</p>
    <SlopForm action={DESIGN_SCORE_REPORT_PATH} button={DESIGN_SCORE_HERO.button} />
    <p class="fine">{DESIGN_SCORE_HERO.fine}</p>
    <div class="visual"><SampleSite /></div>
  </section>

  <section class="seq">
    <h2>what you get</h2>

    <article class="step">
      <div class="text">
        <span class="n">1</span>
        <h3>an instant score</h3>
        <p>Paste a page. Feega reads its HTML and CSS and counts the tells of AI-made design in a second. Higher is better.</p>
      </div>
      <div class="art meter" aria-hidden="true">
        <b>41</b>
        <i><u style:width="41%"></u></i>
        <span>instant score</span>
      </div>
    </article>

    <article class="step">
      <div class="text">
        <span class="n">2</span>
        <h3>pins on the page</h3>
        <p>Every finding names the element, the rule it breaks and the fix. In the Feega editor they are drawn right on your running app.</p>
      </div>
      <div class="art pins" aria-hidden="true">
        <span><i></i>purple gradient</span>
        <span><i></i>heading leading left at default</span>
        <span><i></i>footer without legal links</span>
      </div>
    </article>

    <article class="step wide">
      <div class="text">
        <span class="n">3</span>
        <h3>the full review from your AI</h3>
        <p>Pick an assistant. It opens with your page address and the grading rubric already filled in, and answers with a score out of 100, a score per category and the fixes.</p>
      </div>
      <div class="art ai"><ProviderRow prompt={designScorePrompt(EXAMPLE_URL)} place="design_score" /></div>
    </article>

    <article class="step">
      <div class="text">
        <span class="n">4</span>
        <h3>fix it in your code</h3>
        <p>The Checks menu of the Feega editor measures your running app at desktop and phone size and scores each category. Edit, and the change lands in the source.</p>
      </div>
      <div class="art shot"><img src="/img/design-score/score-panel.png" alt="The Feega Checks menu showing a design score of 92 out of 100 with desktop and phone scores per category" width="640" height="476" loading="lazy" /></div>
    </article>
  </section>

  <section class="weights">
    <h2>{CATEGORIES_HEADING}</h2>
    <WeightsDonut />
  </section>

  <section class="faq-block">
    <h2>questions</h2>
    <Faq items={DESIGN_SCORE_FAQ} />
  </section>

  <section class="close">
    <h2>{MEASURE_HEADING}</h2>
    <p class="lead">{MEASURE_LEAD}</p>
    <div class="command"><CommandField command={DESIGN_SCORE_COMMAND} /></div>
  </section>
</ToolShell>

<style>
  h2 {
    margin: 0 0 32px;
    font-size: clamp(32px, 8vw, 48px);
    font-weight: 600;
    letter-spacing: -0.04em;
    line-height: 1;
  }

  .top {
    position: relative;
    isolation: isolate;
  }

  .top::before {
    content: '';
    position: absolute;
    top: -96px;
    left: 50%;
    z-index: -1;
    width: 100vw;
    height: 640px;
    transform: translateX(-50%);
    background: radial-gradient(60% 70% at 25% 0%, rgb(255 81 0 / 0.2), transparent 70%), radial-gradient(60% 70% at 80% 0%, rgb(47 107 255 / 0.22), transparent 70%);
  }

  .visual {
    width: 100%;
    margin: 72px 0 40px;
    padding: 0 16px;
    box-sizing: border-box;
  }

  .seq,
  .weights,
  .faq-block {
    width: 100%;
    margin-top: 120px;
  }

  .step {
    display: grid;
    gap: 28px;
    align-items: center;
    padding: 36px 0;
    border-top: 1px solid rgb(255 255 255 / 0.1);
  }

  .n {
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 28px;
    margin-bottom: 14px;
    border-radius: 50%;
    background: #ff5100;
    color: #000;
    font-family: 'Fragment Mono', monospace;
    font-size: 13px;
  }

  h3 {
    margin: 0 0 10px;
    font-size: 28px;
    font-weight: 600;
    letter-spacing: -0.03em;
  }

  .text p {
    margin: 0;
    max-width: 46ch;
    color: rgb(255 255 255 / 0.65);
    font-size: 17px;
  }

  .art {
    display: grid;
    align-content: center;
    gap: 12px;
    min-height: 200px;
    padding: 28px;
    border-radius: 16px;
    background: #0d0d0d;
    box-shadow: 0 0 0 1px rgb(255 255 255 / 0.08);
  }

  .meter b {
    font-size: 72px;
    font-weight: 600;
    letter-spacing: -0.05em;
    line-height: 1;
    color: #ff5100;
  }

  .meter i {
    height: 6px;
    border-radius: 3px;
    background: #22252d;
  }

  .meter u {
    display: block;
    height: 100%;
    border-radius: 3px;
    background: #ff5100;
  }

  .meter span {
    color: rgb(255 255 255 / 0.5);
    font-family: 'Fragment Mono', monospace;
    font-size: 13px;
  }

  .pins span {
    display: flex;
    align-items: center;
    gap: 10px;
    width: max-content;
    max-width: 100%;
    padding: 4px 12px;
    border-radius: 999px;
    background: #17181c;
    font-family: 'Fragment Mono', monospace;
    font-size: 13px;
  }

  .pins i {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #ff5100;
    box-shadow: 0 0 0 3px rgb(255 81 0 / 0.3);
  }

  .ai {
    background: transparent;
    box-shadow: none;
    padding: 0;
  }

  .shot {
    padding: 0;
    overflow: hidden;
    background: #17181c;
  }

  .shot img {
    display: block;
    width: 100%;
    height: auto;
  }

  .close {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 100%;
    margin: 140px 0 40px;
    text-align: center;
  }

  .command {
    width: 100%;
    max-width: 300px;
    margin-top: 24px;
    font-size: 14px;
  }

  .faq-block :global(.faq details) {
    padding: 16px 0;
    border-bottom: 1px solid rgb(255 255 255 / 0.12);
  }

  .faq-block :global(.faq summary) {
    cursor: pointer;
    font-size: 18px;
  }

  .faq-block :global(.faq p) {
    margin: 10px 0 0;
    max-width: 70ch;
    color: rgb(255 255 255 / 0.65);
  }

  @media (min-width: 810px) {
    .step {
      grid-template-columns: 1fr 1fr;
      gap: 64px;
    }

    .step:nth-of-type(even) .art {
      order: -1;
    }
  }
</style>
