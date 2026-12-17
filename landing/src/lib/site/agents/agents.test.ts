import { describe, expect, it } from 'vitest';
import { pageTitle } from '../llms';
import { SITE_PATHS } from '../paths';
import { expectBrandVoice, expectDocsPage, expectMeta, expectQuestions, expectSourced } from '../surface/check';
import * as agents from './index';
import { AGENTS_DIR_SOURCE, AGENTS_FAQ, AGENTS_HERO, AGENTS_META, AGENTS_PATH, AGENT_LIMITS_SOURCE, AGENT_POWERS, AGENT_SETUP, AGENT_TALK, AGENT_TEAM, CHAT_AGENTS, CHAT_LOGOS, SKILL_COMMAND } from './index';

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

  it('leads with the internal team, not outside agents', () => {
    expect(AGENTS_HERO.heading).toContain('team');
    expect(AGENTS_META.title).toContain('team');
  });

  it('names the tools and prefixes the agents really use to talk', () => {
    expectSourced(AGENT_TALK.flatMap((talk) => (talk.tool ? [{ source: talk.tool.source, needle: talk.tool.name }] : [])));
  });

  it('states the limits the code enforces', () => {
    expectSourced([AGENT_LIMITS_SOURCE, AGENTS_DIR_SOURCE]);
  });

  it('gives every setup row and logo-mapped agent a logo, and never a letter stand-in', () => {
    for (const row of AGENT_SETUP) {
      expect(row.logo, row.name).toBeDefined();
    }
    for (const name of Object.keys(CHAT_LOGOS)) {
      expect(CHAT_AGENTS).toContain(name);
    }
  });
});
