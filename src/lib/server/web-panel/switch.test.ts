import { describe, expect, it } from 'vitest';
import { webPanelOn } from './switch';

describe('webPanelOn', () => {
  it('is off unless the switch is exactly 1', () => {
    expect(webPanelOn({})).toBe(false);
    expect(webPanelOn({ FEEGA_WEB_PANEL: '0' })).toBe(false);
    expect(webPanelOn({ FEEGA_WEB_PANEL: '1' })).toBe(true);
  });
});
