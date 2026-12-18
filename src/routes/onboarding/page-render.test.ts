import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { inviteRoles, ROLES, Setting, startFor } from '$lib/onboarding/profile';
import Profile from './profile/+page.svelte';
import Team from './team/+page.svelte';

const profile = render(Profile, { props: { data: { next: '/app' }, form: null } as never }).body;

describe('the profile step', () => {
  it('draws one card per answer of the first question, not a dropdown', () => {
    expect(profile).not.toContain('<select');
    expect((profile.match(/data-testid="profile-role-/g) ?? []).length).toBe(ROLES.length);
    expect(profile).not.toContain('data-testid="profile-setting-');
    expect(profile).not.toContain('data-testid="profile-found-');
  });

  it('asks one question at a time with a step count, and can be skipped', () => {
    expect(profile).toContain('What do you do?');
    expect(profile).not.toContain('Where do you work?');
    expect(profile).toContain('1/4');
    expect(profile).toContain('data-testid="profile-skip"');
    expect(profile).not.toContain('data-testid="profile-continue"');
  });
});

describe('the team step', () => {
  const teamFor = (setting: Setting | null) =>
    render(Team, { props: { data: { next: '/app', roles: inviteRoles(setting), start: startFor(setting), max: 5 }, form: null } as never }).body;

  it('promises the month of Cloud and can be skipped', () => {
    const body = teamFor(null);

    expect(body).toContain('They get a month of Feega Cloud free when they join.');
    expect(body).toContain('data-testid="team-skip"');
  });

  it('shows Handoff and Studio to freelancers, with the content editor choice', () => {
    const body = teamFor(Setting.Freelance);

    expect(body).toContain('data-kind="handoff"');
    expect(body).toContain('docs.feega.app/more/invite-client/');
    expect(body).toContain('Content editor');
  });

  it('shows the editor basics to everyone else, with no role choice', () => {
    const body = teamFor(Setting.Personal);

    expect(body).toContain('data-kind="editor"');
    expect(body).not.toContain('Content editor');
  });
});
