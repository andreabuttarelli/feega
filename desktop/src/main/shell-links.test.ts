import { describe, expect, it } from 'vitest';
import { SUPPORT_ITEMS } from '../../../inspect/src/support';
import { MCP_DOCS_URL } from '../../../inspect/src/webview/onboarding-slides';
import { shellUrlAllowed } from './shell-links';

describe('links the shell opens', () => {
  it('opens the MCP docs page', () => {
    expect(shellUrlAllowed(MCP_DOCS_URL)).toBe(true);
  });

  it('opens every support link the editor shows', () => {
    for (const item of SUPPORT_ITEMS.filter((entry) => entry.url)) {
      expect(shellUrlAllowed(item.url as string)).toBe(true);
    }
  });

  it('refuses anything else', () => {
    expect(shellUrlAllowed('https://evil.example')).toBe(false);
    expect(shellUrlAllowed('file:///etc/passwd')).toBe(false);
  });
});
