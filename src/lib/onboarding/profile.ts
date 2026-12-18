import { OrgRoleName, type OrgRole } from '../org-roles';

export enum Role {
  Developer = 'developer',
  Designer = 'designer',
  Marketing = 'marketing',
  Product = 'product',
  Founder = 'founder',
  Other = 'other'
}

export enum Setting {
  Freelance = 'freelance',
  Agency = 'agency',
  Startup = 'startup',
  Company = 'company',
  Personal = 'personal'
}

export enum TeamSize {
  Small = '1-10',
  Medium = '11-50',
  Large = '51-200',
  Huge = '200+'
}

export enum FoundVia {
  Search = 'search',
  Ai = 'ai',
  Social = 'social',
  Friend = 'friend',
  Newsletter = 'newsletter',
  Other = 'other'
}

export enum StartKind {
  Editor = 'editor',
  Handoff = 'handoff'
}

export const ROLES: readonly Role[] = [Role.Developer, Role.Designer, Role.Marketing, Role.Product, Role.Founder, Role.Other];
export const SETTINGS: readonly Setting[] = [Setting.Freelance, Setting.Agency, Setting.Startup, Setting.Company, Setting.Personal];
export const TEAM_SIZES: readonly TeamSize[] = [TeamSize.Small, TeamSize.Medium, TeamSize.Large, TeamSize.Huge];
export const FOUND_VIAS: readonly FoundVia[] = [FoundVia.Search, FoundVia.Ai, FoundVia.Social, FoundVia.Friend, FoundVia.Newsletter, FoundVia.Other];

export const ROLE_LABEL: Record<Role, string> = {
  [Role.Developer]: 'Developer',
  [Role.Designer]: 'Designer',
  [Role.Marketing]: 'Marketing',
  [Role.Product]: 'Product',
  [Role.Founder]: 'Founder',
  [Role.Other]: 'Other'
};

export const SETTING_LABEL: Record<Setting, string> = {
  [Setting.Freelance]: 'Freelance',
  [Setting.Agency]: 'Agency',
  [Setting.Startup]: 'Startup',
  [Setting.Company]: 'Company',
  [Setting.Personal]: 'Personal project'
};

export const TEAM_SIZE_LABEL: Record<TeamSize, string> = {
  [TeamSize.Small]: '1 to 10',
  [TeamSize.Medium]: '11 to 50',
  [TeamSize.Large]: '51 to 200',
  [TeamSize.Huge]: 'More than 200'
};

export const FOUND_VIA_LABEL: Record<FoundVia, string> = {
  [FoundVia.Search]: 'Search',
  [FoundVia.Ai]: 'AI assistant',
  [FoundVia.Social]: 'Social',
  [FoundVia.Friend]: 'Friend or colleague',
  [FoundVia.Newsletter]: 'Newsletter or blog',
  [FoundVia.Other]: 'Other'
};

export const ROLE_QUESTION = 'What do you do?';
export const SETTING_QUESTION = 'Where do you work?';
export const TEAM_SIZE_QUESTION = 'How big is the team?';
export const FOUND_VIA_QUESTION = 'How did you find Feega? (optional)';

export const MAX_TEAM_INVITES = 5;

const EMAIL_SEPARATOR = /[\s,;]+/;

export type Answers = { role: Role; setting: Setting; teamSize: TeamSize | null; foundVia: FoundVia | null };

const LEGACY_SETTING: Record<string, Setting> = { me: Setting.Personal, clients: Setting.Freelance };

const ASKS_TEAM_SIZE: Record<Setting, boolean> = {
  [Setting.Freelance]: false,
  [Setting.Agency]: true,
  [Setting.Startup]: false,
  [Setting.Company]: true,
  [Setting.Personal]: false
};

export type StartCard = { kind: StartKind; title: string; body: string; links: { label: string; href: string }[] };

const START_OF: Record<Setting, StartKind> = {
  [Setting.Freelance]: StartKind.Handoff,
  [Setting.Agency]: StartKind.Handoff,
  [Setting.Startup]: StartKind.Editor,
  [Setting.Company]: StartKind.Editor,
  [Setting.Personal]: StartKind.Editor
};

const START_CARD: Record<StartKind, StartCard> = {
  [StartKind.Editor]: {
    kind: StartKind.Editor,
    title: 'Start with the editor',
    body: 'Open your app, click an element and edit it. Every change lands in your code.',
    links: [{ label: 'Get started', href: 'https://docs.feega.app/getting-started/' }]
  },
  [StartKind.Handoff]: {
    kind: StartKind.Handoff,
    title: 'Hand the site to your client',
    body: 'Invite a client to edit text and images in Feega Studio. You review every change as a pull request.',
    links: [
      { label: 'Invite a client', href: 'https://docs.feega.app/more/invite-client/' },
      { label: 'Feega for agencies', href: 'https://www.feega.app/agencies' }
    ]
  }
};

const DEFAULT_INVITE_ROLES: readonly OrgRole[] = [OrgRoleName.Developer];

const CLIENT_INVITE_ROLES: readonly OrgRole[] = [OrgRoleName.Developer, OrgRoleName.ContentEditor];

const INVITE_ROLES: Partial<Record<Setting, readonly OrgRole[]>> = {
  [Setting.Freelance]: CLIENT_INVITE_ROLES,
  [Setting.Agency]: CLIENT_INVITE_ROLES
};

export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role);

export const isSetting = (value: unknown): value is Setting => SETTINGS.includes(value as Setting);

export const asksTeamSize = (setting: Setting | null): boolean => (setting ? ASKS_TEAM_SIZE[setting] : false);

export const settingOf = (value: unknown): Setting | null => (isSetting(value) ? value : (LEGACY_SETTING[value as string] ?? null));

const teamSizeOf = (value: unknown): TeamSize | null => TEAM_SIZES.find((size) => size === value) ?? null;

const foundViaOf = (value: unknown): FoundVia | null => FOUND_VIAS.find((via) => via === value) ?? null;

export function answersOf(input: { role?: unknown; setting?: unknown; audience?: unknown; teamSize?: unknown; foundVia?: unknown }): Answers | null {
  const setting = settingOf(input.setting ?? input.audience);
  if (!isRole(input.role) || !setting) {
    return null;
  }

  return { role: input.role, setting, teamSize: asksTeamSize(setting) ? teamSizeOf(input.teamSize) : null, foundVia: foundViaOf(input.foundVia) };
}

export const startFor = (setting: Setting | null): StartCard => START_CARD[setting ? START_OF[setting] : StartKind.Editor];

export const inviteRoles = (setting: Setting | null): readonly OrgRole[] => (setting && INVITE_ROLES[setting]) || DEFAULT_INVITE_ROLES;

export function emailsOf(raw: string): string[] {
  const emails = raw
    .split(EMAIL_SEPARATOR)
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  return [...new Set(emails)].slice(0, MAX_TEAM_INVITES);
}
