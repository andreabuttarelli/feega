import { describe, expect, it } from 'vitest';
import { OrgRoleName } from '$lib/org-roles';
import { Admission, admit, type HostFacts } from './host-access';

const OWNER = 'owner-1';

const facts = (over: Partial<HostFacts> = {}): HostFacts => ({
  host: { owner_user_id: OWNER, shared: true, revoked_at: null },
  userId: 'ada',
  orgRole: OrgRoleName.Developer,
  member: null,
  ...over
});

describe('admit', () => {
  it('turns away someone who is not in the org of the host', () => {
    expect(admit(facts({ orgRole: null }))).toEqual({ admission: Admission.NotMember });
  });

  it('turns away everyone, the owner included, once the host is revoked', () => {
    const host = { owner_user_id: OWNER, shared: true, revoked_at: '2026-12-18T10:00:00Z' };

    expect(admit(facts({ host, userId: OWNER, orgRole: OrgRoleName.Owner }))).toEqual({ admission: Admission.Revoked });
    expect(admit(facts({ host }))).toEqual({ admission: Admission.Revoked });
  });

  it('keeps the host to its owner while sharing with the team is off', () => {
    const host = { owner_user_id: OWNER, shared: false, revoked_at: null };

    expect(admit(facts({ host }))).toEqual({ admission: Admission.NotShared });
    expect(admit(facts({ host, userId: OWNER, orgRole: OrgRoleName.Owner }))).toEqual({ admission: Admission.Admitted, role: 'editor' });
  });

  it('turns away a member the owner or an admin removed from the host', () => {
    expect(admit(facts({ member: { role: 'editor', removed_at: '2026-12-18T10:00:00Z' } }))).toEqual({ admission: Admission.Removed });
  });

  it('gives an org developer the editor role by default', () => {
    expect(admit(facts())).toEqual({ admission: Admission.Admitted, role: 'editor' });
  });

  it('never gives more than the org role allows, whatever the host says', () => {
    const member = { role: 'editor' as const, removed_at: null };

    expect(admit(facts({ orgRole: OrgRoleName.Viewer, member }))).toEqual({ admission: Admission.Admitted, role: 'viewer' });
    expect(admit(facts({ orgRole: OrgRoleName.ContentEditor, member }))).toEqual({ admission: Admission.Admitted, role: 'viewer' });
  });

  it('keeps everyone out, the owner included, until the pairing code is confirmed', () => {
    const host = { owner_user_id: OWNER, shared: true, revoked_at: null, paired_at: null, remote_enabled: false };

    expect(admit(facts({ host, userId: OWNER, orgRole: OrgRoleName.Owner }))).toEqual({ admission: Admission.NotPaired });
  });

  it('keeps everyone out while remote access is off', () => {
    const host = { owner_user_id: OWNER, shared: true, revoked_at: null, paired_at: '2026-12-20T10:00:00Z', remote_enabled: false };

    expect(admit(facts({ host, userId: OWNER, orgRole: OrgRoleName.Owner }))).toEqual({ admission: Admission.RemoteOff });
  });

  it('lets an admin lower a developer to viewer on this host', () => {
    expect(admit(facts({ member: { role: 'viewer', removed_at: null } }))).toEqual({ admission: Admission.Admitted, role: 'viewer' });
  });
});
