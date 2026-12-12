import { el, pill, run } from '../../../packages/home-ui/src/dom';
import { assignableRoles, can, OrgAction, ROLE_LABEL, type OrgRole } from '../../../src/lib/org-roles';
import type { Team } from '../../../inspect/src/host/teams';
import type { TeamDetail, TeamRequest } from '../main/team-api';

export type TeamHomeBridge = {
  chooseTeam: (id: string) => Promise<unknown>;
  teamOp: (request: TeamRequest) => Promise<string>;
  createTeam: (name: string) => Promise<string>;
  acceptInvite: (token: string) => Promise<string>;
  manageTeam: () => Promise<void>;
  signIn: () => Promise<void>;
};

export type TeamHomeState = { email: string | null; teams: Team[]; team: TeamDetail | null };

const CHEVRONS = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 6 3-3 3 3M5 10l3 3 3-3"/></svg>';
const CHECK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.5 3 3 6-7"/></svg>';
const INVITE_PARAM = 'invite_token';
const DEFAULT_INVITE_ROLE: OrgRole = 'viewer';

const currentOf = (teams: Team[]) => teams.find((one) => one.active) ?? teams[0];

let lastNote = '';

const noteLine = () => el('p', { class: 'team-note', text: lastNote });

const showNote = (_scope: HTMLElement, message: string) => {
  lastNote = message;
  document.querySelectorAll('.team-note').forEach((node) => (node.textContent = message));
};

const tokenOf = (pasted: string) => {
  const text = pasted.trim();
  try {
    return new URL(text).searchParams.get(INVITE_PARAM) ?? text;
  } catch {
    return text;
  }
};

const input = (placeholder: string, field: string) => {
  const node = el('input', { class: 'text-input' }) as HTMLInputElement;
  node.placeholder = placeholder;
  node.dataset.field = field;
  node.addEventListener('keydown', (event) => event.stopPropagation());
  return node;
};

const submitOn = (node: HTMLInputElement, submit: () => void) => node.addEventListener('keydown', (event) => event.key === 'Enter' && submit());

const roleSelect = (roles: readonly OrgRole[], selected: OrgRole, change: (role: OrgRole) => void) => {
  const select = el('select', { class: 'choice' }) as HTMLSelectElement;
  select.append(...roles.map((role) => new Option(ROLE_LABEL[role], role, false, role === selected)));
  select.addEventListener('change', () => change(select.value as OrgRole));
  return select;
};

export function teamSwitcher(state: TeamHomeState, bridge: TeamHomeBridge): HTMLElement[] {
  const current = currentOf(state.teams);
  if (!state.email || !current) {
    return [];
  }
  const trigger = el('button', { class: 'team-trigger', title: 'switch team' }, el('span', { class: 'avatar', text: current.name[0]?.toUpperCase() ?? '' }), el('span', { class: 'team-name', text: current.name }), el('span', { class: 'chev', html: CHEVRONS }));
  trigger.dataset.testid = 'team-switcher';
  const menu = el('div', { class: 'team-menu hidden', role: 'menu' });
  trigger.addEventListener('click', () => menu.classList.toggle('hidden'));

  const entries = state.teams.map((one) => {
    const row = el('button', { class: 'team-option', on: run(() => bridge.chooseTeam(one.id)) }, el('span', { text: one.name }), el('span', { class: 'tick', html: one.id === current.id ? CHECK : '' }));
    row.dataset.testid = 'team-option';
    return row;
  });
  const create = input('new team name', 'team-name');
  const make = async () => {
    const name = create.value.trim();
    if (name) {
      showNote(menu, await bridge.createTeam(name));
    }
  };
  submitOn(create, () => void make());
  menu.append(el('div', { class: 'team-menu-label', text: 'switch team' }), ...entries, el('div', { class: 'divider' }), el('div', { class: 'team-create' }, create, pill('create', 'primary small', () => void make())), noteLine());

  return [el('div', { class: 'team-switch' }, trigger, menu)];
}

const memberRow = (detail: TeamDetail, member: TeamDetail['members'][number], bridge: TeamHomeBridge, panel: HTMLElement) => {
  const label = member.name?.trim() || member.email;
  const manage = can(detail.role, OrgAction.ManageMembers) && member.role !== 'owner';
  const actions = manage
    ? [roleSelect(assignableRoles(detail.role), member.role, async (role) => showNote(panel, await bridge.teamOp({ op: 'set_role', user_id: member.userId, role }))), pill('remove', 'outline small', async () => showNote(panel, await bridge.teamOp({ op: 'remove_member', user_id: member.userId })))]
    : [el('span', { class: 'role', text: ROLE_LABEL[member.role] })];
  const row = el('div', { class: 'member' }, el('span', { class: 'avatar', text: label[0]?.toUpperCase() ?? '' }), el('div', { class: 'who-line' }, el('div', { class: 'name', text: label }), el('div', { class: 'sub', text: member.email })), el('div', { class: 'member-actions' }, ...actions));
  row.dataset.testid = 'member';
  return row;
};

const inviteRow = (invite: TeamDetail['invites'][number], bridge: TeamHomeBridge, panel: HTMLElement) => {
  const state = invite.status === 'expired' ? 'expired' : 'pending';
  const row = el(
    'div',
    { class: 'member' },
    el('span', { class: 'avatar guest', text: invite.email[0]?.toUpperCase() ?? '' }),
    el('div', { class: 'who-line' }, el('div', { class: 'name', text: invite.email }), el('div', { class: 'sub', text: `${ROLE_LABEL[invite.role]} · ${state}` })),
    el('div', { class: 'member-actions' }, pill('resend', 'outline small', async () => showNote(panel, await bridge.teamOp({ op: 'resend_invite', invite_id: invite.id }))), pill('revoke', 'outline small', async () => showNote(panel, await bridge.teamOp({ op: 'revoke_invite', invite_id: invite.id }))))
  );
  row.dataset.testid = 'invite';
  return row;
};

const inviteForm = (detail: TeamDetail, bridge: TeamHomeBridge, panel: HTMLElement) => {
  const roles = assignableRoles(detail.role);
  const email = input('teammate@company.com', 'invite-email');
  const role = roleSelect(roles, roles.includes(DEFAULT_INVITE_ROLE) ? DEFAULT_INVITE_ROLE : roles[0], () => undefined);
  const send = async () => {
    if (email.value.trim()) {
      showNote(panel, await bridge.teamOp({ op: 'invite', email: email.value.trim(), role: role.value }));
    }
  };
  submitOn(email, () => void send());
  return el('div', { class: 'invite-form' }, email, role, pill('invite', 'primary small', () => void send()));
};

const joinForm = (bridge: TeamHomeBridge, panel: HTMLElement) => {
  const link = input('paste an invite link', 'join');
  const join = async () => {
    if (link.value.trim()) {
      showNote(panel, await bridge.acceptInvite(tokenOf(link.value)));
    }
  };
  submitOn(link, () => void join());
  return el('div', { class: 'invite-form join' }, link, pill('join team', 'outline small', () => void join()));
};

const signedOutPanel = (bridge: TeamHomeBridge) =>
  el(
    'section',
    { class: 'team-panel' },
    el('div', { class: 'team-head' }, el('h2', { class: 'group-title', text: 'team' })),
    el('div', { class: 'panel team-body' }, el('div', { class: 'member' }, el('div', { class: 'who-line' }, el('div', { class: 'name', text: 'work with a team' }), el('div', { class: 'sub', text: 'sign in to create a team, invite people and share projects. your local projects stay as they are.' })), el('div', { class: 'member-actions' }, pill('sign in', 'primary small', run(() => bridge.signIn())))))
  );

export function teamPanel(state: TeamHomeState, bridge: TeamHomeBridge): HTMLElement {
  if (!state.email) {
    return signedOutPanel(bridge);
  }
  const detail = state.team;
  const panel = el('section', { class: 'team-panel' });
  const current = currentOf(state.teams);
  const invites = detail !== null && can(detail.role, OrgAction.Invite);
  const head = el('div', { class: 'team-head' }, el('h2', { class: 'group-title', text: current ? `${current.name.toLowerCase()} · members` : 'team' }), pill('manage in browser', 'outline small', run(() => bridge.manageTeam())));
  const rows = detail ? [...detail.members.map((member) => memberRow(detail, member, bridge, panel)), ...(invites ? detail.invites.map((invite) => inviteRow(invite, bridge, panel)) : [])] : [];
  panel.append(head, el('div', { class: 'panel team-body' }, ...rows), ...(detail && invites ? [inviteForm(detail, bridge, panel)] : []), joinForm(bridge, panel), noteLine());
  return panel;
}
