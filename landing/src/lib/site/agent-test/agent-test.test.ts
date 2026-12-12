import { describe, expect, it } from 'vitest';
import { AGENT_TEST_META, AGENT_TEST_PATH, AGENT_TEST_PLACES, AGENT_TEST_PROMPT, AGENT_TEST_SIGN_IN_URL, CLAUDE_WEB_PROMPT_URL, SKILL_NAME } from './index';
import * as agentTest from './index';
import { SITE_PATHS } from '../paths';
import { pageTitle } from '../llms';

const copy = JSON.stringify(agentTest);

describe('agent test page', () => {
  it('is in the sitemap and named for llms.txt', () => {
    expect(SITE_PATHS).toContain(AGENT_TEST_PATH);
    expect(pageTitle(AGENT_TEST_PATH)).toBe(AGENT_TEST_META.title);
  });

  it('fits the title and description limits', () => {
    expect(AGENT_TEST_META.title.length).toBeLessThanOrEqual(60);
    expect(AGENT_TEST_META.description.length).toBeLessThanOrEqual(160);
  });

  it('asks the agent for the feega-test skill by its exact name', () => {
    expect(SKILL_NAME).toBe('feega-test');
    expect(AGENT_TEST_PROMPT).toContain('feega-test skill');
    expect(AGENT_TEST_PROMPT).toContain('npx feega');
  });

  it('keeps the brand voice: no semicolons, no dash used as punctuation', () => {
    expect(copy).not.toMatch(/;|\s[-–—]\s|—/);
  });

  it('signs in with a way back to cloud', () => {
    expect(AGENT_TEST_SIGN_IN_URL).toBe('https://oh.feega.app/login?next=%2Fapp%2Fcloud');
  });

  it('pre-fills the documented claude.ai/code/new link with the whole prompt', () => {
    const url = new URL(CLAUDE_WEB_PROMPT_URL);

    expect(url.origin + url.pathname).toBe('https://claude.ai/code/new');
    expect(url.searchParams.get('q')).toBe(AGENT_TEST_PROMPT);
    expect(CLAUDE_WEB_PROMPT_URL).not.toContain('+');
  });

  it('does not claim the cloud sandbox works', () => {
    expect(AGENT_TEST_PLACES.find((p) => p.title.includes('mobile'))?.status).toBe('soon');
  });
});
