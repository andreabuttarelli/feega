import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
import { CLOUD_PRICES, CloudInterval } from '$lib/cloud-pricing';
import { can, ORG_ROLES, OrgAction } from '$lib/org-roles';
import { BILLING_ONLY_DETAIL, editorSeatsLeft, seatLimit, seatLimitDetail, SEAT_LIMITS, SeatPlan } from '$lib/server/team/seats';

const IN_FREE_CLOUD = Date.parse('2026-12-11T12:00:00Z');
const AFTER_FREE_CLOUD = Date.parse('2027-02-11T12:00:00Z');

describe('i posti da editor', () => {
  it("un'org gratuita ha un numero di editor limitato, i viewer non contano", () => {
    const members = ['owner', 'developer', 'viewer', 'viewer'] as const;

    expect(editorSeatsLeft(SeatPlan.Free, { members: [...members], pendingInviteRoles: [] }, AFTER_FREE_CLOUD)).toBe(SEAT_LIMITS[SeatPlan.Free] - 2);
  });

  it('gli inviti in sospeso da editor occupano un posto', () => {
    expect(editorSeatsLeft(SeatPlan.Free, { members: ['owner'], pendingInviteRoles: ['developer', 'viewer'] }, AFTER_FREE_CLOUD)).toBe(SEAT_LIMITS[SeatPlan.Free] - 2);
  });

  it('a free team has one editor seat, the owner, after the free Cloud period', () => {
    expect(SEAT_LIMITS[SeatPlan.Free]).toBe(1);
    expect(editorSeatsLeft(SeatPlan.Free, { members: ['owner', 'viewer'], pendingInviteRoles: [] }, AFTER_FREE_CLOUD)).toBe(0);
  });

  it('a free team has every editor seat during the free Cloud period', () => {
    expect(seatLimit(SeatPlan.Free, IN_FREE_CLOUD)).toBe(Infinity);
    expect(editorSeatsLeft(SeatPlan.Free, { members: ['owner', 'developer', 'admin', 'viewer'], pendingInviteRoles: ['developer'] }, IN_FREE_CLOUD)).toBe(Infinity);
  });

  it('the upgrade message after the free period names the single free editor', () => {
    expect(seatLimitDetail(SeatPlan.Free, 2, AFTER_FREE_CLOUD).message).toContain('1 editor');
  });

  it("un'org che paga non ha limite", () => {
    expect(editorSeatsLeft(SeatPlan.Paid, { members: Array(50).fill('developer'), pendingInviteRoles: [] })).toBe(Infinity);
  });
});

describe('the price in the seat messages', () => {
  const monthly = CLOUD_PRICES[CloudInterval.Monthly].perMonth;
  const annual = CLOUD_PRICES[CloudInterval.Annual].perMonth;

  it('quotes the Cloud editor price, monthly and annual', () => {
    expect(seatLimitDetail(SeatPlan.Free, 2).message).toContain(`€${monthly}`);
    expect(seatLimitDetail(SeatPlan.Free, 2).message).toContain(`€${annual}`);
    expect(BILLING_ONLY_DETAIL.message).toContain(`€${monthly}`);
    expect(monthly).toBe(15);
  });
});

describe('editors and viewers are free', () => {
  for (const role of ORG_ROLES) {
    const paid = can(role, OrgAction.Edit);

    it(`${role} ${paid ? 'takes a paid seat' : 'takes no seat, as a member or a pending invite'}`, () => {
      const use = { members: ['owner', role], pendingInviteRoles: [role] };

      expect(editorSeatsLeft(SeatPlan.Free, use, AFTER_FREE_CLOUD)).toBe(SEAT_LIMITS[SeatPlan.Free] - (paid ? 3 : 1));
    });
  }
});
