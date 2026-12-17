import { describe, expect, it } from 'vitest';
import { pageTitle } from '../llms';
import { SITE_PATHS } from '../paths';
import { expectBrandVoice, expectFloaters, expectMeta, expectQuestions, expectSourced } from '../surface/check';
import * as mcp from './index';
import { CLIENTS, CONTROLS, LOCAL_TOOLS, MCP_FAQ, MCP_FLOATERS, MCP_META, MCP_PATH, MCP_URL, REMOTE_TOOLS, ServerKind } from './index';

const SIGNIFICANT_LINE = /[a-z]{3,}/i;

describe('mcp page', () => {
  it('is in the sitemap and named for llms.txt', () => {
    expect(SITE_PATHS).toContain(MCP_PATH);
    expect(pageTitle(MCP_PATH)).toBe(MCP_META.title);
  });

  it('fits the title and description limits', () => {
    expectMeta(MCP_META);
  });

  it('keeps the brand voice', () => {
    expectBrandVoice(mcp);
  });

  it('asks its questions as questions', () => {
    expectQuestions(MCP_FAQ);
  });

  it('names only tools the servers define', () => {
    expectSourced(LOCAL_TOOLS.map((tool) => ({ source: tool.source, needle: tool.name })));
    expectSourced(REMOTE_TOOLS.map((tool) => ({ source: tool.source, needle: tool.name })));
  });

  it('backs each safety claim with the docs', () => {
    expectSourced(CONTROLS);
  });

  it('gives every client a remote config that points at the real server', () => {
    for (const client of CLIENTS) {
      expect(client.configs[ServerKind.Remote].code, client.name).toContain(new URL(MCP_URL).host);
    }
  });

  it('copies every line of each config from the docs', () => {
    for (const client of CLIENTS) {
      for (const config of Object.values(client.configs)) {
        const lines = config.code.split('\n').filter((line) => SIGNIFICANT_LINE.test(line));
        expectSourced(lines.map((line) => ({ source: config.source, needle: line.trim().replace(/,$/, '') })));
      }
    }
  });

  it('floats only clients the docs say work with the Feega MCP server', () => {
    expectFloaters(MCP_FLOATERS);
    expectSourced(MCP_FLOATERS.flatMap((client) => [{ source: client.source, needle: 'MCP' }]));
  });
});
