<script lang="ts">
  import { lower } from '../lower';
  import { DOCS_URL, TEAM_URL } from '../links';
  import { primaryCta } from '../install';
  import PriceTag from './PriceTag.svelte';
  import EditorBands from './EditorBands.svelte';
  import { ADD_ONS, FREE_FOR, FREE_LINES, TEAM_FOR, TEAM_LINES, TRIAL_CTA, addOnLine, priceLabel, priceUnit, type CloudPlan } from './plan';
  import type { Currency } from '../../../../../packages/pricing/src/currency';

  let { plan, currency, details = 'hide' }: { plan: CloudPlan; currency: Currency; details?: 'show' | 'hide' } = $props();

  const install = primaryCta();
</script>

<div class="plans" data-hides-ask-ai>
  <article class="plan">
    <div class="strip terminal" aria-hidden="true"><span>$</span>npx feega</div>
    <h3>Free</h3>
    <p class="for">{lower(FREE_FOR)}</p>
    <PriceTag amount="free" unit="forever" cta="get started" href={install.href} plan="extension" />
    <ul>
      {#each FREE_LINES as line (line)}<li>{lower(line)}</li>{/each}
    </ul>
  </article>

  <article class="plan">
    <div class="strip canvas" aria-hidden="true"></div>
    <h3>{plan.name}</h3>
    <p class="for">{lower(TEAM_FOR)}</p>
    <PriceTag prefix="from" amount={priceLabel(currency)} unit={priceUnit()} cta={TRIAL_CTA} href={TEAM_URL} tone="outline" plan="cloud" />
    <ul>
      {#each TEAM_LINES as line (line)}<li>{lower(line)}</li>{/each}
    </ul>
  </article>
</div>

{#if details === 'show'}
  <EditorBands {currency} />
{/if}

<ul class="addons">
  {#each ADD_ONS as addon (addon.title)}
    <li>
      <div class="text">
        <h3>{lower(addon.title)}</h3>
        <p>{lower(addOnLine(addon, currency))}</p>
      </div>
      <span class="soon">coming soon</span>
    </li>
  {/each}
</ul>

<a class="billing" href={`${DOCS_URL}/more/plans-and-pricing/`}>how billing works →</a>

<style>
  p {
    margin: 0;
  }


  .plans {
    display: grid;
    gap: 16px;
    margin-top: 48px;
  }

  .plan {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 28px 24px;
    border-radius: 10px;
    background: #000;
  }

  h3 {
    margin: 0;
    font-size: 26px;
    letter-spacing: -0.04em;
    font-weight: 400;
  }

  .for {
    margin: -8px 0 8px;
    opacity: 0.7;
  }



  ul {
    display: grid;
    align-content: start;
    gap: 12px;
    margin: 8px 0 0;
    padding: 16px 0 0;
    border-top: 1px solid rgba(240, 238, 233, 0.15);
    list-style: none;
  }

  li {
    position: relative;
    padding-left: 24px;
  }

  li::before {
    content: '';
    position: absolute;
    top: 0.5em;
    left: 2px;
    width: 9px;
    height: 5px;
    border-bottom: 1.5px solid #ff5100;
    border-left: 1.5px solid #ff5100;
    transform: rotate(-45deg);
  }




  .addons {
    display: grid;
    gap: 16px;
    margin: 16px 0 0;
    padding: 0;
    border: 0;
    list-style: none;
  }

  .addons li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px 24px;
    padding: 20px 24px;
    border-radius: 10px;
    background: #000;
  }

  .addons li::before {
    content: none;
  }

  .addons h3 {
    font-size: 20px;
  }

  .addons p {
    opacity: 0.7;
  }

  .soon {
    padding: 8px 16px;
    border-radius: 100px;
    box-shadow: inset 0 0 0 1px rgba(240, 238, 233, 0.4);
    font-size: 16px;
  }

  .billing {
    display: inline-block;
    margin-top: 24px;
    padding: 4px 0;
    border-bottom: 1px solid currentColor;
  }

  .strip {
    height: 140px;
    margin: -12px -12px 8px;
    border-radius: 6px;
    background: #111;
  }

  .strip.canvas {
    background: url('/site/home/canvas-poster.webp') center / cover;
  }

  .strip.terminal {
    display: flex;
    align-items: center;
    padding: 0 20px;
    font-family: 'Fragment Mono', monospace;
    font-size: 14px;
    color: rgba(240, 238, 233, 0.8);
  }

  .strip.terminal span {
    color: #ff5100;
    margin-right: 10px;
  }

  @media (min-width: 810px) {
    .plans {
      grid-template-columns: 1fr 1fr;
    }

    .plan {
      display: grid;
      grid-row: span 7;
      grid-template-rows: subgrid;
      align-content: start;
    }

    .plan {
      padding: 40px;
    }
  }

  @media (min-width: 1200px) {
    h3 {
      font-size: 30px;
    }

    .plan {
      padding: 48px;
    }
  }
</style>
