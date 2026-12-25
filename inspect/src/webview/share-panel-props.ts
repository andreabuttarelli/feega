import type { VisitorRole } from '../../../packages/share-protocol/src/frame';
import type { OrgRole } from '../../../src/lib/org-roles';
import type { InviteResult } from '../host/onboarding-profile';
import type { PhoneRow, PhoneState } from '../host/phone-port';
import type { Team } from '../host/teams';
import type { AccountState, ToView, ViewMessage } from '../messages';
import type { ShareLook } from './share-menu';

type ShareView = Extract<ViewMessage, { kind: ToView.Share }>;

export type SharePanelProps = {
  look?: ShareLook;
  testid?: string | null;
  share: ShareView | null;
  account: AccountState;
  pairing: { state: PhoneState; link?: string; phones: PhoneRow[] } | null;
  canInvite: boolean;
  roles: readonly OrgRole[];
  invited: readonly InviteResult[] | null;
  teams: readonly Team[];
  onchooseteam: (id: string) => void;
  onmanageteam: () => void;
  anchor?: HTMLElement | null;
  onhandoff?: () => void;
  onshow: () => void;
  onpair: () => void;
  onpairremove: (id: string) => void;
  onstart: (name: string) => Promise<unknown>;
  onstop: () => Promise<unknown>;
  onkick: (userId: string) => void;
  onrole: (userId: string, role: VisitorRole) => void;
  oninvite: (emails: string, role: string) => void;
  onsignin: () => void;
};
