import { describe, expect, it } from 'vitest';
import { PresenceKind, SandboxPhase, type Presence } from './card';
import { presenceText } from './presence-text';

const NOW = new Date('2026-12-03T12:00:00Z');

describe('presenceText', () => {
  it('says who runs the project locally and on which device', () => {
    const presence: Presence = { kind: PresenceKind.Local, who: 'Andrea', avatar: null, device: 'MacBook' };

    expect(presenceText(presence, NOW)).toBe('Andrea · running on MacBook');
  });

  it('says who edits in the browser', () => {
    expect(presenceText({ kind: PresenceKind.Cloud, who: 'Marco', avatar: null }, NOW)).toBe('Marco · editing in Cloud');
  });

  it.each([
    [SandboxPhase.Running, 'Running · 2 viewing'],
    [SandboxPhase.Starting, 'Starting…'],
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
    expect(presenceText({ kind: PresenceKind.Idle, who: 'Andrea', avatar: null, at }, NOW)).toBe(`Last edited ${ago} by Andrea`);
  });

  it('says so when a project was never edited', () => {
    expect(presenceText({ kind: PresenceKind.Idle, who: null, avatar: null, at: null }, NOW)).toBe('Not edited yet');
  });
});
