import { describe, expect, it } from 'vitest';
import { CarryReady, PresenceKind, SandboxPhase } from '$lib/projects/card';
import { cardOf } from './card-of';
import type { ProjectEntry } from './list';
import { Surface } from './store';

const entry = (over: Partial<ProjectEntry> = {}): ProjectEntry => ({
  id: 'p1',
  name: 'shop',
  framework: 'next',
  repo: 'acme/shop',
  branch: 'main',
  lastOpenedAt: '2026-12-03T09:00:00Z',
  lastEditedAt: null,
  lastEditedBy: null,
  presence: [],
  links: { live: 0, viewers: 0 },
  liveLinkId: null,
  sandbox: null,
  ...over
});

describe('cardOf activity time', () => {
  it('uses the last edit when there is one', () => {
    expect(cardOf(entry({ lastEditedAt: '2026-12-03T11:00:00Z' })).at).toBe('2026-12-03T11:00:00Z');
  });

  it('falls back to the last open', () => {
    expect(cardOf(entry()).at).toBe('2026-12-03T09:00:00Z');
  });
});

describe('cardOf', () => {
  it('keeps the identity of the project', () => {
    expect(cardOf(entry())).toMatchObject({ id: 'p1', name: 'shop', repo: 'acme/shop', branch: 'main', liveLinkId: null });
  });

  it('maps a local and a cloud presence to who and device', () => {
    const card = cardOf(
      entry({
        presence: [
          { userId: 'a', name: 'Ada', avatar: 'https://s.co/a.webp', surface: Surface.Local, device: 'MacBook', since: '2026-12-03T09:00:00Z' },
          { userId: 'b', name: 'Bo', avatar: null, surface: Surface.Cloud, device: null, since: '2026-12-03T09:00:00Z' }
        ]
      })
    );

    expect(card.presence).toEqual([
      { kind: PresenceKind.Local, who: 'Ada', avatar: 'https://s.co/a.webp', device: 'MacBook' },
      { kind: PresenceKind.Cloud, who: 'Bo', avatar: null }
    ]);
  });

  it('adds a running line with the viewers when the sandbox runs', () => {
    const card = cardOf(entry({ sandbox: 'running', links: { live: 1, viewers: 3 }, liveLinkId: 's1' }));

    expect(card.presence).toEqual([{ kind: PresenceKind.Sandbox, phase: SandboxPhase.Running, viewers: 3 }]);
    expect(card.liveLinkId).toBe('s1');
  });

  it.each([
    ['creating', SandboxPhase.Starting],
    ['installing', SandboxPhase.Starting],
    ['starting', SandboxPhase.Starting],
    ['warning', SandboxPhase.Running],
    ['stopping', SandboxPhase.Paused],
    ['stopped', SandboxPhase.Paused]
  ])('shows a %s sandbox as %s', (sandbox, phase) => {
    expect(cardOf(entry({ sandbox })).presence).toEqual([{ kind: PresenceKind.Sandbox, phase, viewers: 0 }]);
  });

  it.each(['failed', 'deleted', null])('shows nothing for a %s sandbox, even with a share link', (sandbox) => {
    const card = cardOf(entry({ sandbox, links: { live: 1, viewers: 0 }, liveLinkId: 's1' }));

    expect(card.presence[0].kind).toBe(PresenceKind.Idle);
  });

  it('falls back to the last edit when nobody is on the project', () => {
    const card = cardOf(entry({ lastEditedAt: '2026-12-03T08:00:00Z', lastEditedBy: { id: 'a', name: 'Ada', avatar: 'https://s.co/a.webp' } }));

    expect(card.presence).toEqual([{ kind: PresenceKind.Idle, who: 'Ada', avatar: 'https://s.co/a.webp', at: '2026-12-03T08:00:00Z' }]);
  });

  it('shows not edited yet for a project never edited', () => {
    expect(cardOf(entry()).presence).toEqual([{ kind: PresenceKind.Idle, who: null, avatar: null, at: null }]);
  });
});

describe('cardOf carried work', () => {
  it('says nothing for a project with no carried work', () => {
    expect(cardOf(entry()).ready).toBeNull();
  });

  it('says the work is ready here when some was carried', () => {
    expect(cardOf(entry({ carryReadyAt: '2026-12-03T09:30:00Z' })).ready).toBe(CarryReady.Here);
  });

  it('says it takes Pro when the plan asks for it', () => {
    expect(cardOf(entry({ carryReadyAt: '2026-12-03T09:30:00Z' }), CarryReady.NeedsPro).ready).toBe(CarryReady.NeedsPro);
  });
});
