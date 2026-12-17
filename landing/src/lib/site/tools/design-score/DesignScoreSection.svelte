<script lang="ts">
  import { CATEGORIES_HEADING, DESIGN_SCORE_COMMAND, MEASURE_LEAD, SECTION_HEADING, SECTION_LEAD, designScorePrompt } from './index';
  import SampleSite from './SampleSite.svelte';
  import WeightsDonut from './WeightsDonut.svelte';
  import ProviderRow from '../user-test/ProviderRow.svelte';
  import CommandField from '../../CommandField.svelte';

  const EXAMPLE_URL = 'https://yoursite.com';
</script>

<section class="ds">
  <h2 class="site-display">{SECTION_HEADING}</h2>
  <p class="lead">{SECTION_LEAD}</p>
  <div class="visual"><SampleSite /></div>

  <article class="step">
    <div class="text">
      <span class="n">1</span>
      <h3>the full review from your AI</h3>
      <p>Pick an assistant. It opens with your page address and the grading rubric already filled in, and answers with a score out of 100, a score per category and the fixes.</p>
    </div>
    <div class="art ai"><ProviderRow prompt={designScorePrompt(EXAMPLE_URL)} place="design_score" /></div>
  </article>

  <article class="step">
    <div class="text">
      <span class="n">2</span>
      <h3>fix it in your code</h3>
      <p>The Checks menu of the Feega editor measures your running app at desktop and phone size and scores each category. Edit, and the change lands in the source.</p>
    </div>
    <div class="art shot"><img src="/img/design-score/score-panel.png" alt="The Feega Checks menu showing a design score of 92 out of 100 with desktop and phone scores per category" width="640" height="476" loading="lazy" /></div>
  </article>

  <h2 class="site-display weights-h">{CATEGORIES_HEADING}</h2>
  <WeightsDonut />

  <div class="close">
    <p class="lead">{MEASURE_LEAD}</p>
    <div class="command"><CommandField command={DESIGN_SCORE_COMMAND} /></div>
  </div>
</section>

<style>
  .ds {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 100%;
    margin-top: 140px;
    text-align: center;
  }

  .visual {
    width: 100%;
    margin: 64px 0 56px;
    padding: 0 16px;
    box-sizing: border-box;
  }

  .step {
    display: grid;
    gap: 28px;
    align-items: center;
    width: 100%;
    padding: 40px 0;
    border-top: 1px solid rgb(255 255 255 / 0.1);
    text-align: left;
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
    justify-items: center;
    gap: 12px;
    padding: 28px;
    border-radius: 16px;
    background: #0d0d0d;
    box-shadow: 0 0 0 1px rgb(255 255 255 / 0.08);
    text-align: center;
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

  .weights-h {
    margin: 120px 0 40px;
    align-self: flex-start;
  }

  .close {
    display: flex;
    flex-direction: column;
    align-items: center;
    margin-top: 96px;
  }

  .command {
    width: 100%;
    max-width: 300px;
    margin-top: 24px;
    font-size: 14px;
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
