import { describe, expect, it } from 'vitest';
import { llmsFullTxt, llmsTxt } from './llms';
import { CLAUDE_CODE_COMMAND, MCP_CLIENT_CONFIG, MCP_URL, PLUGIN_INSTALL_COMMAND, PLUGIN_MARKETPLACE_COMMAND, claudeConnectorLink } from '../../../../packages/connect/src/connect';

const HEADING = '## Set up Feega for your agent';

const sectionOf = (text: string) => text.split('\n\n').slice(text.split('\n\n').indexOf(HEADING) + 1, text.split('\n\n').indexOf('## Where it runs')).join('\n\n');

describe('llms.txt setup section', () => {
  it('comes right after the summary, before anything else', () => {
    const blocks = llmsTxt().split('\n\n');

    expect(blocks.indexOf(HEADING)).toBe(2);
    expect(blocks.indexOf(HEADING)).toBeLessThan(blocks.indexOf('## Where it runs'));
  });

  it('tells an agent the Claude Code command, the plugin, the claude.ai connector, a generic MCP config and npx feega', () => {
    const section = sectionOf(llmsTxt());

    for (const text of [CLAUDE_CODE_COMMAND, PLUGIN_MARKETPLACE_COMMAND, PLUGIN_INSTALL_COMMAND, claudeConnectorLink(), MCP_URL, MCP_CLIENT_CONFIG, 'npx feega']) {
      expect(section).toContain(text);
    }
  });

  it('says the sign-in happens in the browser and asks for no token', () => {
    const section = sectionOf(llmsTxt());

    expect(section).toMatch(/sign(s)? in .*browser/i);
    expect(section).toMatch(/no token/i);
    expect(section).not.toContain(';');
  });

  it('is in the full file too', () => {
    expect(llmsFullTxt()).toContain(HEADING);
    expect(llmsFullTxt()).toContain(CLAUDE_CODE_COMMAND);
  });
});
