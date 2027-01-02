import type { VisitorRole } from '../../../packages/share-protocol/src/frame';
import { OrgRoleName, type OrgRole } from '../../../src/lib/org-roles';
import type { InviteResult } from '../host/onboarding-profile';
import { PhoneState } from '../host/phone-port';
import { CODE_LIFE_MS, countdownOf } from './phone-view';
import { PopoverState } from './share-view';

export enum Who {
  Phone = 'my phone',
  Other = 'someone else'
}

export enum Page {
  Main = 'main',
  Phone = 'phone',
  People = 'people',
  Team = 'team'
}

export enum Right {
  Look = 'can look',
  Edit = 'can edit'
}

export const SHEET_MAX_PX = 640;
export const QR_DESKTOP_PX = 180;
export const QR_SHEET_PX = 180;

const VISITOR_ROLE: Record<Right, VisitorRole> = { [Right.Look]: 'viewer', [Right.Edit]: 'editor' };

const TEAM_ROLE: Record<Right, OrgRoleName> = { [Right.Look]: OrgRoleName.Viewer, [Right.Edit]: OrgRoleName.ContentEditor };

const RIGHTS = [Right.Look, Right.Edit];

export const rightOf = (role: VisitorRole): Right => (role === 'editor' ? Right.Edit : Right.Look);

export const otherRight = (right: Right): Right => (right === Right.Edit ? Right.Look : Right.Edit);

export const visitorRoleOf = (right: Right): VisitorRole => VISITOR_ROLE[right];

export const teamRoleOf = (right: Right): OrgRoleName => TEAM_ROLE[right];

export const rightsOf = (roles: readonly OrgRole[]): Right[] => RIGHTS.filter((right) => roles.includes(TEAM_ROLE[right]));

export enum PhoneStage {
  Hidden = 'hidden',
  Code = 'code',
  SignIn = 'sign-in',
  TurnOn = 'turn-on',
  Wait = 'wait'
}

const STAGE: Record<PhoneState, PhoneStage> = {
  [PhoneState.Closed]: PhoneStage.Wait,
  [PhoneState.Ready]: PhoneStage.Code,
  [PhoneState.SignIn]: PhoneStage.SignIn,
  [PhoneState.Off]: PhoneStage.TurnOn,
  [PhoneState.Unavailable]: PhoneStage.TurnOn
};

export function phoneStageOf(pairing: { state: PhoneState; link?: string } | null): PhoneStage {
  if (!pairing) {
    return PhoneStage.Hidden;
  }

  const stage = STAGE[pairing.state];

  return stage === PhoneStage.Code && !pairing.link ? PhoneStage.Wait : stage;
}

export const codeLeftMs = (shownAt: number, now: number): number => CODE_LIFE_MS - (now - shownAt);

export const codeClock = (leftMs: number): string => countdownOf(leftMs);

export const codeExpired = (leftMs: number): boolean => leftMs <= 0;

export enum Switch {
  Hidden = 'hidden',
  Off = 'off',
  Starting = 'starting',
  On = 'on'
}

const SWITCH: Record<PopoverState, Switch> = {
  [PopoverState.Unavailable]: Switch.Hidden,
  [PopoverState.SignedOut]: Switch.Off,
  [PopoverState.Offline]: Switch.Off,
  [PopoverState.Starting]: Switch.Starting,
  [PopoverState.Upgrade]: Switch.Off,
  [PopoverState.Live]: Switch.On
};

export const switchOf = (state: PopoverState): Switch => SWITCH[state];

export const SWITCH_WORDS = {
  off: 'nobody can see this site yet',
  on: 'anyone with the link can look',
  create: 'create a link',
  stop: 'stop sharing',
  confirm: 'i understand, create',
  notice: 'sharing puts your app on the internet. everyone with the link sees the whole running site',
  unavailable: 'sharing works from the feega extension and from npx feega',
  signInShare: 'sign in to Feega to share',
  signIn: 'sign in to Feega to invite people',
  noInvite: 'only owners and admins of your team can invite',
  nobody: 'nobody is here now',
  waiting: 'getting your code',
  phone: 'only devices signed in with your account can connect',
  phoneSignIn: 'Sign in to connect this computer',
  phoneTurnOn: 'Turn on to connect this computer',
  unreachable: 'this computer is not reachable from outside, so your phone cannot connect',
  noDevices: 'no phone paired yet',
  noTeam: 'you are not in a team yet',
  teamSees: 'they will see every project of the team'
};

export function connectedLine(visitors: number, phones: number): string | null {
  const total = visitors + phones;
  if (total === 0) {
    return null;
  }

  return total === 1 ? '1 connected now' : `${total} connected now`;
}

export type InvitedRow = { email: string; line: string; ok: boolean };

export const invitedRows = (results: readonly InviteResult[] | null): InvitedRow[] => (results ?? []).map((one) => ({ email: one.email, ok: one.ok, line: one.ok ? 'invited' : one.message || 'not sent' }));

export const sheetOf = (width: number): boolean => width < SHEET_MAX_PX;

export const qrPxOf = (sheet: boolean): number => (sheet ? QR_SHEET_PX : QR_DESKTOP_PX);
