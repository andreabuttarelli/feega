// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { markOf } from './agent-mark';

describe('markOf', () => {
  it('draws the logo of a known agent', () => {
    expect(markOf('claude', 'Claude Code').querySelector('svg')?.getAttribute('aria-label')).toBe('Claude Code');
    expect(markOf('gemini', 'Gemini CLI').querySelector('path')).not.toBeNull();
    expect(markOf('feega', 'Feega').querySelector('svg')).not.toBeNull();
  });

  it('falls back to the first letter when there is no logo', () => {
    expect(markOf('nobody', 'Nobody CLI').textContent).toBe('N');
  });
});
