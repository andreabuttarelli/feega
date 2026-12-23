import { describe, expect, it } from 'vitest';
import { PresenceKind, SandboxPhase, type Presence, type ProjectCard } from './card';
import { isLit, shownOnPhone } from './phone-visible';

const idle: Presence[] = [{ kind: PresenceKind.Idle, who: null, avatar: null, at: '2026-12-23T10:00:00Z' }];
const running: Presence[] = [{ kind: PresenceKind.Sandbox, phase: SandboxPhase.Running, viewers: 1 }];
const project = (repo: string | null, presence: ProjectCard['presence']): ProjectCard => ({ id: 'p', name: 'p', repo, branch: null, presence, liveLinkId: null, at: '2026-12-23T10:00:00Z' });

describe('projects shown on a phone', () => {
  it('shows a project that opens in the browser', () => {
    expect(shownOnPhone(project('me/p', idle))).toBe(true);
  });

  it('hides a project that lives on a computer that is off', () => {
    expect(shownOnPhone(project(null, idle))).toBe(false);
  });

  it('shows a project on a computer that is working now', () => {
    expect(shownOnPhone(project(null, running))).toBe(true);
    expect(isLit(running[0])).toBe(true);
  });
});
