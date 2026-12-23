import { describe, expect, it } from 'vitest';
import { PresenceKind, SandboxPhase, type Presence } from './card';
import { presenceText } from './presence-text';

const NOW = new Date('2026-12-03T12:00:00Z');

describe('presenceText', () => {
  it('says who is working now', () => {
    const presence: Presence = { kind: PresenceKind.Local, who: 'Andrea', avatar: null, device: 'MacBook' };

    expect(presenceText(presence, NOW)).toBe('Andrea · working now');
  });

  it('says who is working now in Cloud', () => {
    expect(presenceText({ kind: PresenceKind.Cloud, who: 'Marco', avatar: null }, NOW)).toBe('Marco · working now');
  });

  it.each([
    [SandboxPhase.Running, 'Online · 2 watching'],
    [SandboxPhase.Starting, 'Getting ready'],
    [SandboxPhase.Paused, 'Paused']
  ])('says what the sandbox is doing: %s', (phase, text) => {
    expect(presenceText({ kind: PresenceKind.Sandbox, phase, viewers: 2 }, NOW)).toBe(text);
  });

  it.each([
    ['2026-12-03T11:59:40Z', 'just now'],
    ['2026-12-03T11:55:00Z', '5m ago'],
    ['2026-12-03T10:00:00Z', '2h ago'],
    ['2026-12-01T12:00:00Z', '2d ago']
  ])('says when nobody is on it: %s', (at, ago) => {
    expect(presenceText({ kind: PresenceKind.Idle, who: 'Andrea', avatar: null, at }, NOW)).toBe(`edited ${ago} by Andrea`);
  });

  it('says so when a project was never edited', () => {
    expect(presenceText({ kind: PresenceKind.Idle, who: null, avatar: null, at: null }, NOW)).toBe('Not edited yet');
  });
});
