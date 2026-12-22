import { describe, expect, it } from 'vitest';
import { LinkState } from '../transport/reconnect';
import { Banner, statusOf, troubleOf } from './status-banner';

describe('troubleOf', () => {
  it('says nothing about a gone computer while another one works', () => {
    const linked = [{ state: LinkState.Unreachable }, { state: LinkState.Connected }];

    expect(troubleOf(linked)).toBeUndefined();
  });

  it('names the trouble when nothing works', () => {
    const linked = [{ state: LinkState.Unreachable }];

    expect(troubleOf(linked)).toBe(linked[0]);
  });

  it('still asks to scan again while another one works', () => {
    const linked = [{ state: LinkState.Repair }, { state: LinkState.Connected }];

    expect(troubleOf(linked)).toBe(linked[0]);
  });
});

describe('statusOf', () => {
  it('names the paired computer and whether it is online', () => {
    expect(statusOf({ connected: true, demo: true, linked: [{ label: 'Andrea MacBook', online: true }] })).toEqual({ banner: Banner.Computer, label: 'Andrea MacBook', online: true });
  });

  it('names a computer that works before one that is gone', () => {
    const linked = [{ label: 'Mac :1', online: false }, { label: 'Mac :2', online: true }];

    expect(statusOf({ connected: true, demo: false, linked })).toEqual({ banner: Banner.Computer, label: 'Mac :2', online: true });
  });

  it('labels fixture data as a demo', () => {
    expect(statusOf({ connected: false, demo: true, linked: [] }).banner).toBe(Banner.Demo);
  });

  it('shows nothing when there is nothing to say', () => {
    expect(statusOf({ connected: false, demo: false, linked: [] }).banner).toBe(Banner.None);
  });
});
