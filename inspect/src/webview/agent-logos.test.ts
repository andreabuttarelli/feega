import { describe, expect, it } from 'vitest';
import { AcpId } from '../host/ai/acp-agents';
import boxes from './agent-logo-boxes.json';
import { ACP_LOGOS, AGENT_LOGOS } from './agent-logos';
import { markOf } from './ai-view';

const LOGO_PX = 11;
const MAX_OFFSET_PX = 0.5;

describe('provider logos', () => {
  it.each(Object.values(AcpId))('has a logo for %s', (id) => {
    expect(markOf(id, id).logo).not.toBeNull();
  });

  it.each(Object.values({ ...AGENT_LOGOS, ...ACP_LOGOS }).map((logo) => [logo.label, logo] as const))('centres %s in its viewBox', (label, logo) => {
    const box = (boxes as Record<string, { x: number; y: number; width: number; height: number }>)[label];
    const [x, y, w, h] = logo.viewBox.split(' ').map(Number);
    const scale = LOGO_PX / Math.max(w, h);

    expect(Math.abs(box.x + box.width / 2 - (x + w / 2)) * scale).toBeLessThanOrEqual(MAX_OFFSET_PX);
    expect(Math.abs(box.y + box.height / 2 - (y + h / 2)) * scale).toBeLessThanOrEqual(MAX_OFFSET_PX);
  });
});
