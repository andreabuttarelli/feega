import { describe, expect, it } from 'vitest';
import { Banner, statusOf } from './status-banner';

describe('statusOf', () => {
  it('names the paired computer and whether it is online', () => {
    expect(statusOf({ connected: true, demo: true, linked: [{ label: 'Andrea MacBook', online: true }] })).toEqual({ banner: Banner.Computer, label: 'Andrea MacBook', online: true });
  });

  it('labels fixture data as a demo', () => {
    expect(statusOf({ connected: false, demo: true, linked: [] }).banner).toBe(Banner.Demo);
  });

  it('shows nothing when there is nothing to say', () => {
    expect(statusOf({ connected: false, demo: false, linked: [] }).banner).toBe(Banner.None);
  });
});
