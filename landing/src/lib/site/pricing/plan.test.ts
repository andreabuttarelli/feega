import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cloudCards, cloudFrom, cloudFromAny, freeAnswer } from './plan';
import { ADD_ON_PLANS } from '../../../../../src/lib/credit-plans';
import { Currency } from '../../../../../packages/pricing/src/currency';
import { faqFor } from '../home';
import { pricingMeta } from '../seo';
import { homeJsonLd } from '../structured-data';
import { llmsTxt } from '../llms';

describe('the Cloud price', () => {
  it('starts at 20 a month, in the currency of the visitor', () => {
    expect(cloudFrom(Currency.Eur)).toBe('€20');
    expect(cloudFrom(Currency.Usd)).toBe('$20');
    expect(cloudFromAny()).toBe('€20 or $20');
  });

  it('shows the Cloud plans the app sells, in the visitor currency', () => {
    expect(cloudCards(Currency.Eur).map((card) => card.price)).toEqual(['€20', '€50', '€100']);
    expect(cloudCards(Currency.Eur)[0].lines[0]).toContain('2,000 credits');
    expect(cloudCards(Currency.Usd)[0].price).toBe('$20');
    expect(cloudCards(Currency.Usd)[0].lines[0]).toContain('1,800 credits');
  });

  it('sends each price to the payment of a plan the app sells, in the currency shown', () => {
    expect(cloudCards(Currency.Usd).map((card) => card.href)).toEqual(ADD_ON_PLANS.map((plan) => `https://oh.feega.app/app/checkout/${plan.id}?currency=${Currency.Usd}`));
  });

  it('says the price in one currency only, never both, once the visitor is known', () => {
    const usd = [freeAnswer(cloudFrom(Currency.Usd)), ...faqFor(cloudFrom(Currency.Usd)).map((f) => f.a), pricingMeta(cloudFrom(Currency.Usd)).description, pricingMeta(cloudFrom(Currency.Usd)).title].join(' ');

    expect(usd).toContain('$20');
    expect(usd).not.toContain('€');
    expect(freeAnswer(cloudFrom(Currency.Eur))).toContain('€20');
    expect(freeAnswer(cloudFrom(Currency.Eur))).not.toContain('$');
  });

  it('names both currencies where the visitor cannot be known', () => {
    expect(freeAnswer(cloudFromAny())).toContain('€20 or $20');
    expect(pricingMeta(cloudFromAny()).description).toContain('€20 or $20 a month for the whole team');
  });

  it('puts the free offer and the three Cloud plans in the structured data offers', () => {
    const offers = (currency: Currency) => {
      const blocks = [...homeJsonLd(currency).matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));

      return blocks.find((b) => b['@type'] === 'SoftwareApplication').offers;
    };

    expect(offers(Currency.Usd)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ price: 0 }),
        expect.objectContaining({ name: 'Feega Cloud Starter', price: 20, priceCurrency: 'USD' }),
        expect.objectContaining({ name: 'Feega Cloud Plus', price: 50, priceCurrency: 'USD' }),
        expect.objectContaining({ name: 'Feega Cloud Max', price: 100, priceCurrency: 'USD' })
      ])
    );
    expect(offers(Currency.Eur)).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'Feega Cloud Starter', price: 20, priceCurrency: 'EUR' })]));
  });

  it('lists the three Cloud plans in llms.txt', () => {
    expect(llmsTxt()).toContain('Feega Cloud Starter €20 or $20 a month');
    expect(llmsTxt()).toContain('Feega Cloud Plus €50 or $50 a month');
    expect(llmsTxt()).toContain('Feega Cloud Max €100 or $100 a month');
  });
});

describe('the plans', () => {
  it('the free answer no longer says coming soon', () => {
    expect(freeAnswer(cloudFromAny())).not.toMatch(/coming soon/i);
    expect(freeAnswer(cloudFromAny())).toMatch(/Cloud/);
    expect(freeAnswer(cloudFromAny())).toMatch(/Feega Cloud.*unlimited seats/);
    expect(freeAnswer(cloudFromAny())).not.toMatch(/limited time/);
    expect(freeAnswer(cloudFromAny())).not.toMatch(/per editor|free trial|Viewers are free/);
  });

  it('shows no notes under the price cards', () => {
    const grid = readFileSync('src/lib/site/pricing/PriceGrid.svelte', 'utf8');
    expect(grid).not.toContain('class="start"');
  });
});
