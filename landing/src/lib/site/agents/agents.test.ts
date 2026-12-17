import { describe, expect, it } from 'vitest';
import { pageTitle } from '../llms';
import { SITE_PATHS } from '../paths';
import { expectBrandVoice, expectDocsPage, expectMeta, expectQuestions, expectSourced } from '../surface/check';
import * as agents from './index';
import { AGENTS_FAQ, AGENTS_META, AGENTS_PATH, AGENT_POWERS, AGENT_SETUP, AGENT_TEAM, CHAT_AGENTS, SKILL_COMMAND } from './index';

const CHAT_AGENT_COUNT = 18;

describe('agents page', () => {
  it('is in the sitemap and named for llms.txt', () => {
    expect(SITE_PATHS).toContain(AGENTS_PATH);
    expect(pageTitle(AGENTS_PATH)).toBe(AGENTS_META.title);
  });

  it('fits the title and description limits', () => {
    expectMeta(AGENTS_META);
  });

  it('keeps the brand voice', () => {
    expectBrandVoice(agents);
  });

  it('asks its questions as questions', () => {
    expectQuestions(AGENTS_FAQ);
  });

  it('lists every agent the chat panel talks to, as the code names them', () => {
    expect(CHAT_AGENTS).toHaveLength(CHAT_AGENT_COUNT);
    expectSourced(CHAT_AGENTS.map((agent) => ({ source: 'inspect/src/host/ai/acp-agents.ts', needle: `label: '${agent}'` })));
  });

  it('names only tools that exist', () => {
    expectSourced(AGENT_POWERS.flatMap((power) => power.tools.map((tool) => ({ source: tool.source, needle: tool.name }))));
  });

  it('links each setup row to a docs page that exists', () => {
    for (const row of AGENT_SETUP) {
      expectDocsPage(row.doc);
    }
  });

  it('names the default team as the code does', () => {
    expectSourced(AGENT_TEAM.map((member) => ({ source: 'inspect/src/agents/agent-def.ts', needle: `name: '${member.name}'` })));
  });

  it('installs the skill the docs install', () => {
    expectSourced([{ source: 'web-docs/src/content/docs/more/ai-agents.md', needle: SKILL_COMMAND }]);
  });
});
