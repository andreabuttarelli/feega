import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TRIAL_CTA, trialNote, PLAN, TEAM_LINES, FREE_LINES, freeAnswer, priceLabel, priceUnit, ADD_ONS, addOnLine } from './plan';
import { TRIAL_DAYS } from '../../../../../packages/pricing/src/trial';
import { Currency } from '../../../../../packages/pricing/src/currency';
import { priceCopy, priceCopyAny } from '../../../../../packages/pricing/src/prices';
import { faqFor } from '../home';
import { pricingMeta } from '../seo';
import { homeJsonLd } from '../structured-data';
import { TEAM_URL } from '../links';
import { llmsTxt } from '../llms';

describe('the Pro price', () => {
  it('is 15 per editor a month, in the currency of the visitor', () => {
    expect(PLAN.name).toBe('Pro');
    expect(priceLabel(Currency.Eur)).toBe('€15');
    expect(priceLabel(Currency.Usd)).toBe('$15');
    expect(PLAN.per).toBe('editor');
  });

  it('labels the price per seat a month, with the add-ons listed', () => {
    expect(priceUnit()).toBe('/mo/seat');
    expect(ADD_ONS.map((a) => a.title)).toEqual(['Feega credits', 'Cloud compute']);
  });

  it('writes the add-on prices in the currency of the switch', () => {
    const lines = (currency: Currency) => ADD_ONS.map((a) => addOnLine(a, currency));

    expect(lines(Currency.Eur)[0]).toContain('from €20/mo');
    expect(lines(Currency.Eur)[1]).toContain('from €25/mo');
    expect(lines(Currency.Usd)[0]).toContain('from $20/mo');
    expect(lines(Currency.Usd)[1]).toContain('from $25/mo');
    expect(lines(Currency.Usd).join(' ')).not.toContain('€');
  });

  it('says the price in one currency only, never both, once the visitor is known', () => {
    const usd = [freeAnswer(priceCopy(Currency.Usd)), ...faqFor(priceCopy(Currency.Usd)).map((f) => f.a), pricingMeta(priceCopy(Currency.Usd)).description, pricingMeta(priceCopy(Currency.Usd)).title].join(' ');

    expect(usd).toContain('$15');
    expect(usd).not.toContain('€');
    expect(freeAnswer(priceCopy(Currency.Eur))).toContain('€15');
    expect(freeAnswer(priceCopy(Currency.Eur))).not.toContain('$');
  });

  it('names both currencies where the visitor cannot be known', () => {
    expect(freeAnswer(priceCopyAny())).toContain('€15 or $15');
    expect(pricingMeta(priceCopyAny()).description).toContain('€15 or $15 per editor a month');
  });

  it('puts the price of the visitor currency in the structured data offers', () => {
    const offers = (currency: Currency) => {
      const blocks = [...homeJsonLd(currency).matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));

      return blocks.find((b) => b['@type'] === 'SoftwareApplication').offers;
    };

    expect(offers(Currency.Usd)).toEqual(expect.arrayContaining([expect.objectContaining({ price: 15, priceCurrency: 'USD' })]));
    expect(offers(Currency.Eur)).toEqual(expect.arrayContaining([expect.objectContaining({ price: 15, priceCurrency: 'EUR' })]));
  });



  it('lists the bands in llms.txt and as structured data offers', () => {
    expect(llmsTxt()).toContain('editors 1 to 3 are €15 or $15 each a month');

    const blocks = [...homeJsonLd(Currency.Eur).matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
    const offers = blocks.find((b) => b['@type'] === 'SoftwareApplication').offers;

    expect(offers).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'Pro, editors 4 to 10', price: 13, priceCurrency: 'EUR' })]));
  });

  it('starts a team in the app', () => {
    expect(TEAM_URL).toBe('https://oh.feega.app/app/team');
  });
});

describe('the plans', () => {
  it('free includes Cloud in the browser for one editor, without live share', () => {
    expect(FREE_LINES.join(' ')).toMatch(/browser/);
    expect(FREE_LINES).toContain('Feega Cloud in the browser (beta, some apps)');
    expect(FREE_LINES.join(' ')).not.toMatch(/Live links/);
    expect(FREE_LINES.join(' ')).not.toMatch(/Comments/);
  });

  it('team lists what it adds', () => {
    expect(TEAM_LINES).toContain('Live links, anyone with the link, visitors sign in free');
    expect(TEAM_LINES).toContain('Real-time collaboration');
    expect(TEAM_LINES).toContain('Comments');
    expect(TEAM_LINES).toContain('Collaborators-only links');
    expect(TEAM_LINES).toContain('Team members and roles');
    expect(TEAM_LINES).toContain('GitHub sync');
  });

  it('the free answer no longer says coming soon', () => {
    expect(freeAnswer(priceCopyAny())).not.toMatch(/coming soon/i);
    expect(freeAnswer(priceCopyAny())).toMatch(/Cloud/);
    expect(freeAnswer(priceCopyAny())).toMatch(/Live links, comments and real-time collaboration need Pro/);
    expect(freeAnswer(priceCopyAny())).toMatch(/Viewers are free/);
  });
  it('shows no notes under the price cards', () => {
    const grid = readFileSync('src/lib/site/pricing/PriceGrid.svelte', 'utf8');
    expect(grid).not.toContain('class="start"');
  });
});

describe('the Pro trial', () => {
  it('invites to a 7-day free trial', () => {
    expect(TRIAL_CTA).toBe('start 7-day free trial');
  });

  it('says what comes after the trial, under the total', () => {
    expect(trialNote('$158')).toBe('7 days free, then $158/mo');
  });

  it('is the length the app puts on checkout', () => {
    expect(TRIAL_DAYS).toBe(7);
  });
});
