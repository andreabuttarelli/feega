import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import SlopPage from '../../../../routes/tools/ai-slop-checker/+page.svelte';
import ReportPage from '../../../../routes/tools/ai-slop-checker/report/+page.svelte';
import { ASSISTANTS, askUrl } from '../../ask-ai/assistants';
import { PAGE_TITLES } from '../../llms';
import { SITE_PATHS } from '../../paths';
import { SLOP_META, SLOP_REPORT_PATH, TOOLS } from '../index';
import { runCheck } from '../slop/check';
import { Outcome } from '../slop/handle';
import type { ReportData } from '../slop/load';
import { CATEGORIES, DESIGN_SCORE_FAQ, PROVIDER_URL_LIMIT, designScorePrompt, weightShares } from './index';

const TARGET = 'https://www.1752.vc/';
const HTML = `<html><body class="text-center"><h1>Unlock Seamless Workflows</h1><p>It's not a tool. It's a system — robust and effortless.</p><p>Elevate your team today.</p></body></html>`;

const reportData = async (): Promise<ReportData> => {
  const report = await runCheck(TARGET, {
    fetcher: async () => ({ status: 200, headers: { 'content-type': 'text/html' }, body: HTML }),
    resolve: async () => ['93.184.216.34']
  });

  return { result: { outcome: Outcome.Report, report }, target: TARGET };
};

describe('the design score inside the AI slop checker', () => {
  it('has no page of its own', () => {
    expect(existsSync(new URL('../../../../routes/tools/design-score', import.meta.url))).toBe(false);
    expect(SITE_PATHS).not.toContain('/tools/design-score');
    expect(TOOLS.map((tool) => tool.path)).not.toContain('/tools/design-score');
    expect(Object.keys(PAGE_TITLES)).not.toContain('/tools/design-score');
  });

  it('keeps AI slop checker as the lead keyword and mentions the design score', () => {
    expect(SLOP_META.title.startsWith('AI slop checker')).toBe(true);
    expect(SLOP_META.title.toLowerCase()).toContain('design score');
    expect(SLOP_META.description.toLowerCase()).toContain('design score');
    expect(SLOP_META.description.length).toBeLessThanOrEqual(160);
  });

  it('shows the slop check first, then the design score with its donut and the npx command', () => {
    const { body } = render(SlopPage);

    expect(body.indexOf('name="url"')).toBeLessThan(body.indexOf('design score'));
    expect(body).toContain(`action="${SLOP_REPORT_PATH}"`);
    expect(body).toContain('How the 12 categories share the 100 points');
    expect(body).toContain('npx feega score');
  });

  it('shows the example score higher is better, like the report', () => {
    const { body } = render(SlopPage);

    expect(body).toContain('AI slop score 75');
    expect(body).not.toMatch(/slop score 25/i);
  });

  it('uses no semicolons in its copy', () => {
    expect(JSON.stringify(DESIGN_SCORE_FAQ)).not.toContain(';');
    expect(designScorePrompt(TARGET)).not.toContain(';');
  });
});

describe('the prefilled prompt', () => {
  const prompt = designScorePrompt(TARGET);

  it('names the page to review', () => {
    expect(prompt).toContain(TARGET);
  });

  it('lists every category with its weight', () => {
    for (const category of CATEGORIES) {
      expect(prompt).toContain(`${category.name} (${category.weight})`);
    }
  });

  it('carries the key thresholds', () => {
    expect(prompt).toContain('0.7 to 1.15');
    expect(prompt).toContain('negative tracking');
    expect(prompt).toContain('footer');
    expect(prompt).toMatch(/section mix/i);
    expect(prompt).toMatch(/copy and clarity/i);
    expect(prompt).toContain('deliberate');
  });

  it('asks for the overall score, category scores with reasons and fixes', () => {
    expect(prompt).toContain('/100');
    expect(prompt).toMatch(/per category/i);
    expect(prompt).toMatch(/fixes/i);
  });

  it('fits every assistant link inside the URL limit', () => {
    for (const assistant of ASSISTANTS) {
      expect(askUrl(assistant, prompt).length).toBeLessThanOrEqual(PROVIDER_URL_LIMIT);
    }
  });
});

describe('the slop report with the design score', () => {
  it('shows the slop score higher is better, the provider links with the prompt, the donut and the command', async () => {
    const data = await reportData();
    const { body } = render(ReportPage, { props: { data } });
    const prompt = designScorePrompt(TARGET);

    expect(body).toContain('aria-label="ai slop score ');
    expect(body).not.toContain('Slop score ');
    expect(body).toContain('get the full design review from your AI');
    expect(body).toContain('How the 12 categories share the 100 points');
    expect(body).toContain('npx feega score www.1752.vc');
    for (const assistant of ASSISTANTS) {
      expect(body).toContain(`href="${askUrl(assistant, prompt).replace(/&/g, '&amp;')}"`);
    }
  });

  it('keeps the slop form when the page was refused', () => {
    const data: ReportData = { result: { outcome: Outcome.Refused, refusal: 'private-address' as never, message: 'That address points to a private network, so it cannot be checked.' }, target: 'http://127.0.0.1' };
    const { body } = render(ReportPage, { props: { data } });

    expect(body).toContain('private network');
    expect(body).toContain(`action="${SLOP_REPORT_PATH}"`);
  });

  it('gives every category a one line summary and shares that add up to one', () => {
    expect(CATEGORIES.every((category) => category.short.length > 0 && category.short.length <= 60)).toBe(true);
    expect(weightShares().reduce((sum, row) => sum + row.share, 0)).toBeCloseTo(1);
  });
});
