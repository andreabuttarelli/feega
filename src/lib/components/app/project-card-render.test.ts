import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import '$lib/i18n';
import { CarryReady, PresenceKind, type ProjectCard } from '$lib/projects/card';
import ProjectCardView from './ProjectCard.svelte';

const card = (ready: CarryReady | null): ProjectCard => ({
  id: 'p1',
  name: 'shop',
  repo: 'acme/shop',
  branch: 'main',
  presence: [{ kind: PresenceKind.Idle, who: null, avatar: null, at: null }],
  liveLinkId: null,
  at: '2026-12-03T09:00:00Z',
  ready
});

const html = (ready: CarryReady | null) => render(ProjectCardView, { props: { project: card(ready) } }).body;

describe('project card carried work', () => {
  it('shows nothing when no work was carried', () => {
    expect(html(null)).not.toContain('card-ready');
  });

  it('says the work is ready here, with no way to Pro for a person on Pro', () => {
    const body = html(CarryReady.Here);

    expect(body).toContain('Your work is ready here');
    expect(body).not.toContain('card-ready-pro');
  });

  it('adds the way to Pro for a free person, to the billing page', () => {
    const body = html(CarryReady.NeedsPro);

    expect(body).toContain('Your work is ready here');
    expect(body).toMatch(/data-testid="card-ready-pro"/);
    expect(body).toContain('/app/settings/billing');
  });
});
