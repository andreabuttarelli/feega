import { describe, expect, it } from 'vitest';
import { PresenceKind, SandboxPhase, type ProjectCard } from '$lib/projects/card';
import { webStateOf } from './state';

const card = (over: Partial<ProjectCard>): ProjectCard => ({ id: 'p1', name: 'shop', repo: null, branch: null, presence: [], liveLinkId: null, at: '2026-12-27T10:00:00.000Z', ...over });

describe('webStateOf', () => {
  it('carries the email and one entry per project', () => {
    expect(webStateOf('a@feega.app', [card({})])).toEqual({ email: 'a@feega.app', projects: [{ id: 'p1', name: 'shop', at: '2026-12-27T10:00:00.000Z', sandbox: false, path: null }] });
  });

  it('points a project with a repo at its page', () => {
    expect(webStateOf(null, [card({ repo: 'acme/shop' })]).projects[0]?.path).toBe('/app/p/acme--shop');
  });

  it('marks a project that has a machine in Cloud', () => {
    const cards = [card({ presence: [{ kind: PresenceKind.Sandbox, phase: SandboxPhase.Running, viewers: 0 }] })];

    expect(webStateOf(null, cards).projects[0]?.sandbox).toBe(true);
  });
});
