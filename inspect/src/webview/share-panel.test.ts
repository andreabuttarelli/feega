import { describe, expect, it } from 'vitest';
import { OrgRoleName } from '../../../src/lib/org-roles';
import { PhoneState } from '../host/phone-port';
import { PhoneStage, Right, Switch, codeClock, codeExpired, codeLeftMs, connectedLine, invitedRows, otherRight, phoneStageOf, qrPxOf, rightOf, rightsOf, sheetOf, switchOf, teamRoleOf, visitorRoleOf } from './share-panel';
import { PopoverState } from './share-view';

describe('share panel rights', () => {
  it('offers only the rights the team has a role for', () => {
    expect(rightsOf([OrgRoleName.Owner, OrgRoleName.Viewer, OrgRoleName.ContentEditor])).toEqual([Right.Look, Right.Edit]);
    expect(rightsOf([OrgRoleName.Developer, OrgRoleName.Viewer])).toEqual([Right.Look]);
    expect(rightsOf([])).toEqual([]);
  });

  it('maps a right to the visitor role and the team role', () => {
    expect(visitorRoleOf(Right.Look)).toBe('viewer');
    expect(visitorRoleOf(Right.Edit)).toBe('editor');
    expect(teamRoleOf(Right.Look)).toBe(OrgRoleName.Viewer);
    expect(teamRoleOf(Right.Edit)).toBe(OrgRoleName.ContentEditor);
    expect(rightOf('client')).toBe(Right.Look);
    expect(otherRight(Right.Look)).toBe(Right.Edit);
  });
});

describe('share panel phone code', () => {
  it('hides my phone when pairing does not exist', () => {
    expect(phoneStageOf(null)).toBe(PhoneStage.Hidden);
  });

  it('shows a code only when pairing is ready with a link', () => {
    expect(phoneStageOf({ state: PhoneState.Ready, link: 'x' })).toBe(PhoneStage.Code);
    expect(phoneStageOf({ state: PhoneState.Ready })).toBe(PhoneStage.Wait);
    expect(phoneStageOf({ state: PhoneState.SignIn })).toBe(PhoneStage.SignIn);
    expect(phoneStageOf({ state: PhoneState.Off })).toBe(PhoneStage.TurnOn);
  });

  it('counts the code down and expires it', () => {
    expect(codeClock(codeLeftMs(1000, 1000))).toBe('2:00');
    expect(codeClock(codeLeftMs(1000, 61_000))).toBe('1:00');
    expect(codeExpired(codeLeftMs(0, 120_000))).toBe(true);
    expect(codeExpired(codeLeftMs(0, 119_000))).toBe(false);
  });
});

describe('share panel state', () => {
  it('is on only when the share is live', () => {
    expect(switchOf(PopoverState.Live)).toBe(Switch.On);
    expect(switchOf(PopoverState.Offline)).toBe(Switch.Off);
    expect(switchOf(PopoverState.Unavailable)).toBe(Switch.Hidden);
  });

  it('says who is connected', () => {
    expect(connectedLine(0, 0)).toBeNull();
    expect(connectedLine(1, 0)).toBe('1 connected now');
    expect(connectedLine(2, 1)).toBe('3 connected now');
  });

  it('lists invites with their outcome', () => {
    expect(invitedRows([{ email: 'a@b.co', ok: true }, { email: 'c@d.co', ok: false, message: 'already a member' }])).toEqual([
      { email: 'a@b.co', ok: true, line: 'invited' },
      { email: 'c@d.co', ok: false, line: 'already a member' }
    ]);
  });

  it('turns into a sheet under 640 px with a smaller code that stays scannable', () => {
    expect(sheetOf(639)).toBe(true);
    expect(sheetOf(640)).toBe(false);
    expect(qrPxOf(true)).toBeGreaterThanOrEqual(180);
    expect(qrPxOf(true)).toBeLessThan(qrPxOf(false));
  });
});
