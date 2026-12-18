import { describe, expect, it } from 'vitest';
import { OrgRoleName } from '$lib/org-roles';
import { answersOf, emailsOf, FoundVia, FOUND_VIAS, inviteRoles, Role, ROLES, Setting, SETTINGS, startFor, StartKind, TeamSize, TEAM_SIZES } from './profile';

describe('profile answers', () => {
  it('accepts a role and a setting', () => {
    expect(answersOf({ role: 'designer', setting: 'freelance' })).toEqual({ role: Role.Designer, setting: Setting.Freelance, teamSize: null, foundVia: null });
  });

  it.each([
    [{ role: 'astronaut', setting: 'personal' }],
    [{ role: 'developer', setting: 'everyone' }],
    [{ role: '', setting: '' }],
    [{}]
  ])('refuses %j', (input) => {
    expect(answersOf(input)).toBeNull();
  });

  it.each([
    ['me', Setting.Personal],
    ['clients', Setting.Freelance],
    ['startup', Setting.Startup],
    ['company', Setting.Company]
  ])('reads the old audience %s as %s', (audience, setting) => {
    expect(answersOf({ role: 'founder', audience })?.setting).toBe(setting);
  });

  it('keeps the team size only where the setting asks for it', () => {
    expect(answersOf({ role: 'product', setting: 'agency', teamSize: '11-50' })?.teamSize).toBe(TeamSize.Medium);
    expect(answersOf({ role: 'product', setting: 'company', teamSize: '200+' })?.teamSize).toBe(TeamSize.Huge);
    expect(answersOf({ role: 'product', setting: 'startup', teamSize: '11-50' })?.teamSize).toBeNull();
    expect(answersOf({ role: 'product', setting: 'agency', teamSize: '7' })?.teamSize).toBeNull();
  });

  it('keeps how they found Feega when it is on the list', () => {
    expect(answersOf({ role: 'other', setting: 'personal', foundVia: 'ai' })?.foundVia).toBe(FoundVia.Ai);
    expect(answersOf({ role: 'other', setting: 'personal', foundVia: 'carrier pigeon' })?.foundVia).toBeNull();
  });

  it('has no free text', () => {
    expect(answersOf({ role: 'other', setting: 'personal', ...{ other: 'Copywriter' } })).toEqual({ role: Role.Other, setting: Setting.Personal, teamSize: null, foundVia: null });
  });
});

describe('first screen rule table', () => {
  it('every setting has a start', () => {
    for (const setting of SETTINGS) {
      expect(startFor(setting).links.length).toBeGreaterThan(0);
    }
  });

  it.each([Setting.Freelance, Setting.Agency])('%s lands on Handoff and Studio', (setting) => {
    const start = startFor(setting);

    expect(start.kind).toBe(StartKind.Handoff);
    expect(start.links.map((link) => link.href)).toEqual(['https://docs.feega.app/more/invite-client/', 'https://www.feega.app/agencies']);
  });

  it.each(SETTINGS.filter((setting) => setting !== Setting.Freelance && setting !== Setting.Agency))('%s lands on the editor basics', (setting) => {
    expect(startFor(setting).kind).toBe(StartKind.Editor);
  });

  it('no setting yet lands on the editor basics', () => {
    expect(startFor(null).kind).toBe(StartKind.Editor);
  });
});

describe('invite roles', () => {
  it('invites developers by default', () => {
    for (const setting of [...SETTINGS, null]) {
      expect(inviteRoles(setting)[0]).toBe(OrgRoleName.Developer);
    }
  });

  it('offers content editor to freelancers and agencies only', () => {
    expect(inviteRoles(Setting.Freelance)).toContain(OrgRoleName.ContentEditor);
    expect(inviteRoles(Setting.Agency)).toContain(OrgRoleName.ContentEditor);
    expect(inviteRoles(Setting.Personal)).not.toContain(OrgRoleName.ContentEditor);
  });

  it('knows the options of each question', () => {
    expect(ROLES).toHaveLength(6);
    expect(SETTINGS).toHaveLength(5);
    expect(TEAM_SIZES).toHaveLength(4);
    expect(FOUND_VIAS).toHaveLength(6);
  });
});

describe('emailsOf', () => {
  it('splits on spaces, commas, semicolons and lines, lowercased, without repeats', () => {
    expect(emailsOf('A@x.co; b@x.co,\n a@x.co  c@x.co')).toEqual(['a@x.co', 'b@x.co', 'c@x.co']);
  });

  it('keeps five at most', () => {
    expect(emailsOf('a@x.co b@x.co c@x.co d@x.co e@x.co f@x.co')).toHaveLength(5);
  });
});
