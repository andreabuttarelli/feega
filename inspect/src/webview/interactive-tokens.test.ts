import { describe, expect, it } from 'vitest';
import { interactiveTokens } from './interactive-tokens';

describe('the tokens a card gets', () => {
  it('takes the shell tokens first and the editor ones after', () => {
    const tokens = interactiveTokens((name) => ({ '--sh-card': ' #101010 ', '--ui-panel': '#fff', '--ui-text': '#eee' })[name] ?? '');

    expect(tokens.bg).toBe('#101010');
    expect(tokens.text).toBe('#eee');
  });

  it('has orange and electric blue even when the page defines nothing', () => {
    const tokens = interactiveTokens(() => '');

    expect(tokens.accent).toBe('#ff5100');
    expect(tokens.blue).toBe('#2a5cff');
  });
});
