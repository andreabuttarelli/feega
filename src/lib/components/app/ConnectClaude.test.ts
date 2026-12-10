import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import '$lib/i18n';
import ConnectClaude from './ConnectClaude.svelte';
import { AGENT_PROMPT, CLAUDE_CODE_COMMAND, PLUGIN_INSTALL_COMMAND, PLUGIN_MARKETPLACE_COMMAND, claudeConnectorLink } from '../../../../packages/connect/src/connect';
import { LOGO_PATHS } from '../../../../packages/desktop-ui/src/logos';

const draw = () => render(ConnectClaude).body;

describe('connect Claude card', () => {
  it('opens with the Feega mark, a link glyph and the Claude mark', () => {
    const body = draw();

    expect(body).toContain('data-testid="connect-logos"');
    expect(body).toContain('class="feega-mark');
    expect(body).toContain(`d="${LOGO_PATHS.Claude}"`);
    expect(body).toContain('fill="#D97757"');
    expect(body).toContain('data-testid="connect-link-glyph"');
  });

  it('offers three tabs in order: Claude.ai, Claude Code, Other agents', () => {
    const body = draw();
    const tabs = [...body.matchAll(/<button[^>]*role="tab"[^>]*>(.*?)<\/button>/gs)].map((match) => match[1].replace(/<[^>]+>/g, '').trim());

    expect(tabs).toEqual(['Claude.ai', 'Claude Code', 'Other agents']);
    expect(body.match(/role="tab"[^>]*aria-selected="true"/g)).toHaveLength(1);
  });

  it('adds the connector from one primary link in a new tab', () => {
    const links = draw().match(/<a[^>]*data-testid="add-to-claude"[^>]*>/g) ?? [];

    expect(links).toHaveLength(1);
    expect(links[0]).toContain(`href="${claudeConnectorLink().replaceAll('&', '&amp;')}"`);
    expect(links[0]).toContain('target="_blank"');
    expect(links[0]).toContain('rel="noopener noreferrer"');
  });

  it('shows each command and the prompt with one copy button per box', () => {
    const body = draw();

    for (const text of [CLAUDE_CODE_COMMAND, PLUGIN_MARKETPLACE_COMMAND, PLUGIN_INSTALL_COMMAND, AGENT_PROMPT]) {
      expect(body).toContain(text);
    }
    expect(body.match(/data-testid="connect-copy"/g)).toHaveLength(3);
  });

  it('keeps unselected panels hidden', () => {
    const body = draw();

    expect(body.match(/role="tabpanel"/g)).toHaveLength(3);
    expect(body.match(/role="tabpanel"[^>]*hidden/g)).toHaveLength(2);
  });

  it('has no semicolons in its copy', () => {
    expect(draw().replace(/<[^>]+>/g, '')).not.toContain(';');
  });
});
