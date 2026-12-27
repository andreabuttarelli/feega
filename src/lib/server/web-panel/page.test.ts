import { describe, expect, it } from 'vitest';
import { panelPage } from './page';

describe('panelPage', () => {
  const page = panelPage('abc123');

  it('loads the shell before the panel, both with the nonce', () => {
    expect(page.html.indexOf('/app-panel/shell.js')).toBeLessThan(page.html.indexOf('/app-panel/panel.js'));
    expect(page.html.match(/nonce="abc123"/g)).toHaveLength(2);
  });

  it('allows scripts only with the nonce and talks only to its own origin', () => {
    expect(page.csp).toContain("script-src 'nonce-abc123'");
    expect(page.csp).toContain("connect-src 'self'");
    expect(page.csp).toContain("default-src 'none'");
    expect(page.csp).toContain("frame-ancestors 'self'");
  });
});
