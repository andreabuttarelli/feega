import { describe, expect, it, vi } from 'vitest';
import { GUTTER, applyChrome } from './chrome';

describe('the title bar inset a host asks for', () => {
  it('sets the css variable the bar reads', () => {
    const style = { setProperty: vi.fn() };

    applyChrome(style, { titlebarInset: 88 });

    expect(style.setProperty).toHaveBeenCalledWith('--titlebar-inset', '88px');
  });

  it('the normal page gutter is 14px', () => {
    expect(GUTTER).toBe(14);
  });
});
