import type { PhoneOutcome, PushEvent } from '../../../packages/share-protocol/src/push';
import type { TeamApi } from './content/team-mode';
import type { FigmaApi } from './figma-import';
import type { AppToolsApi, AppsApi } from './apps-host';
import type { GithubApi } from './github-account';
import type { ProfileApi } from './onboarding-profile';
import type { InviteApi } from './invite/invite-api';
import type { PageShareApi } from './data/page-share';
import type { AiCredits } from '../messages';
import type { UseGroup, UsePeriod } from './usage/credit-use';

export const TEAM_PAGE_PATH = '/app/team';

export type Team = { id: string; name: string; slug: string; role: string; active: boolean };

export type MobileDevice = { id: string; platform: string; lastSeenAt: string | null };

export type TeamsApi = Partial<GithubApi> & Partial<ProfileApi> & {
  teamUrl: string;
  teams: () => Promise<Team[]>;
  chooseTeam: (orgId: string) => Promise<unknown>;
  gatewayUrl?: string;
  saveEnv?: (project: string, vars: { key: string; value: string }[]) => Promise<unknown>;
  credits?: () => Promise<AiCredits>;
  creditUse?: (by: UseGroup) => Promise<UsePeriod[]>;
  invite?: InviteApi;
  siteEdit?: TeamApi;
  figma?: FigmaApi;
  apps?: AppsApi & AppToolsApi;
  pageShares?: PageShareApi;
  pushPhone?: (events: PushEvent[]) => Promise<PhoneOutcome>;
  mobileDevices?: () => Promise<MobileDevice[]>;
};

export const teamPageUrl = (base: string): string => `${base}${TEAM_PAGE_PATH}`;
