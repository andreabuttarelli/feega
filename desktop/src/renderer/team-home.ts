import { el, run } from '../../../packages/home-ui/src/dom';
import { assignableRoles, can, OrgAction, ROLE_LABEL, type OrgRole } from '../../../src/lib/org-roles';
import type { Team } from '../../../inspect/src/host/teams';
import type { TeamDetail, TeamRequest } from '../main/team-api';
import { ICON_CHECK, ICON_CHEVRONS, ICON_PLUS } from './nav-icons';
import { popover } from './popover';

export type TeamHomeBridge = {
  chooseTeam: (id: string) => Promise<unknown>;
  teamOp: (request: TeamRequest) => Promise<string>;
  createTeam: (name: string) => Promise<string>;
  acceptInvite: (token: string) => Promise<string>;
  manageTeam: () => Promise<void>;
  signIn: () => Promise<void>;
};

export type TeamHomeState = { email: string | null; teams: Team[]; team: TeamDetail | null };

const INVITE_PARAM = 'invite_token';
const DEFAULT_INVITE_ROLE: OrgRole = 'viewer';
const TEAM_LEAD = 'The people in this team and what they can do.';

const currentOf = (teams: Team[]) => teams.find((one) => one.active) ?? teams[0];

const initialOf = (text: string) => text.trim()[0]?.toUpperCase() ?? '';

let lastNote = '';

const noteLine = () => el('p', { class: `notice${lastNote ? ' shown' : ''}`, text: lastNote });

const showNote = (message: string) => {
  lastNote = message;
  document.querySelectorAll('.notice').forEach((node) => ((node.textContent = message), node.classList.toggle('shown', message !== '')));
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
  const node = el('input', { class: 'field-input' }) as HTMLInputElement;
  node.placeholder = placeholder;
  node.dataset.field = field;
  node.addEventListener('keydown', (event) => event.stopPropagation());
  return node;
};

const submitOn = (node: HTMLInputElement, submit: () => void) => node.addEventListener('keydown', (event) => event.key === 'Enter' && submit());

const button = (text: string, kind: string, on: () => void) => el('button', { class: `btn ${kind}`, text, on });

const roleSelect = (roles: readonly OrgRole[], selected: OrgRole, change: (role: OrgRole) => void) => {
  const select = el('select', { class: 'field-select' }) as HTMLSelectElement;
  select.append(...roles.map((role) => new Option(ROLE_LABEL[role], role, false, role === selected)));
  select.addEventListener('change', () => change(select.value as OrgRole));
  return select;
};

const face = (label: string, kind = '') => el('span', { class: `face ${kind}`.trim(), text: initialOf(label) });

const menuLabel = (text: string) => el('div', { class: 'fd-menu-label', text });

const menuItem = (children: (Node | string)[], on: () => void) => el('button', { class: 'fd-item', on }, ...children);

export function teamSwitch(state: TeamHomeState, bridge: TeamHomeBridge, openTeam: () => void): HTMLElement {
  const current = currentOf(state.teams);
  if (!state.email || !current) {
    const row = el('button', { class: 'side-team', on: run(() => bridge.signIn()) }, el('span', { class: 'side-team-name', text: 'sign in for teams' }));
    row.dataset.testid = 'team-signin';
    return el('div', { class: 'side-slot' }, row);
  }
  const trigger = el('button', { class: 'side-team' }, el('span', { class: 'side-team-name', text: current.name }), el('span', { class: 'chev', html: ICON_CHEVRONS }));
  trigger.dataset.testid = 'team-switcher';
  const menu = el('div', { class: 'fd-menu', role: 'menu' });

  const entries = state.teams.map((one) => {
    const row = menuItem([el('span', { class: 'grow', text: one.name }), el('span', { class: 'tick', html: one.id === current.id ? ICON_CHECK : '' })], run(() => bridge.chooseTeam(one.id)));
    row.dataset.testid = 'team-option';
    return row;
  });

  const name = input('new team name', 'team-name');
  name.dataset.keep = '';
  const make = async () => {
    if (name.value.trim()) {
      showNote(await bridge.createTeam(name.value.trim()));
    }
  };
  submitOn(name, () => void make());
  const creator = el('div', { class: 'menu-create hidden' }, name, button('create', 'primary compact', () => void make()));
  creator.dataset.keep = '';
  const reveal = el('button', { class: 'fd-item' }, el('span', { class: 'plus', html: ICON_PLUS }), el('span', { text: 'New team' }));
  reveal.dataset.keep = '';
  reveal.dataset.testid = 'team-new';
  reveal.addEventListener('click', () => (creator.classList.remove('hidden'), name.focus()));

  menu.append(menuLabel('Switch team'), ...entries, el('div', { class: 'fd-sep' }), reveal, creator, menuItem([el('span', { text: 'Team settings' })], openTeam), noteLine());
  popover(trigger, menu);

  return el('div', { class: 'side-slot' }, trigger, menu);
}

const memberRow = (detail: TeamDetail, member: TeamDetail['members'][number], bridge: TeamHomeBridge) => {
  const label = member.name?.trim() || member.email;
  const manage = can(detail.role, OrgAction.ManageMembers) && member.role !== 'owner';
  const actions = manage
    ? [roleSelect(assignableRoles(detail.role), member.role, async (role) => showNote(await bridge.teamOp({ op: 'set_role', user_id: member.userId, role }))), button('Remove', 'ghost', async () => showNote(await bridge.teamOp({ op: 'remove_member', user_id: member.userId })))]
    : [el('span', { class: 'role', text: ROLE_LABEL[member.role] })];
  const who = el('div', { class: 'who' }, el('span', { class: 'name', text: label }), ...(member.name?.trim() ? [el('span', { class: 'email', text: member.email })] : []));
  const row = el('li', { class: 'row' }, face(label), who, el('div', { class: 'row-end' }, ...actions));
  row.dataset.testid = 'member';
  return row;
};

const inviteRow = (invite: TeamDetail['invites'][number], bridge: TeamHomeBridge) => {
  const state = invite.status === 'expired' ? 'expired' : 'pending';
  const who = el('div', { class: 'who' }, el('span', { class: 'name', text: invite.email }), el('span', { class: 'email', text: `${ROLE_LABEL[invite.role]} · ${state}` }));
  const resend = button('Resend', 'ghost', async () => showNote(await bridge.teamOp({ op: 'resend_invite', invite_id: invite.id })));
  const revoke = button('Revoke', 'ghost', async () => showNote(await bridge.teamOp({ op: 'revoke_invite', invite_id: invite.id })));
  const row = el('li', { class: 'row' }, face(invite.email, 'guest'), who, el('div', { class: 'row-end' }, resend, revoke));
  row.dataset.testid = 'invite';
  return row;
};

const panel = (title: string, description: string | null, ...body: HTMLElement[]) =>
  el('section', { class: 'tpanel' }, el('header', {}, el('h2', { text: title }), ...(description ? [el('p', { text: description })] : [])), ...body);

const labelled = (text: string, control: HTMLElement, grow = false) => el('label', { class: `labelled${grow ? ' grow' : ''}` }, el('span', { text }), control);

const inviteForm = (detail: TeamDetail, bridge: TeamHomeBridge) => {
  const roles = assignableRoles(detail.role);
  const email = input('name@company.com', 'invite-email');
  const role = roleSelect(roles, roles.includes(DEFAULT_INVITE_ROLE) ? DEFAULT_INVITE_ROLE : roles[0], () => undefined);
  const send = async () => {
    if (email.value.trim()) {
      showNote(await bridge.teamOp({ op: 'invite', email: email.value.trim(), role: role.value }));
    }
  };
  submitOn(email, () => void send());
  return panel('Invite by email', 'Viewers and content editors are free. Admins and developers count towards the Team plan.', el('div', { class: 'form-row' }, labelled('Email', email, true), labelled('Role', role), button('Send invite', 'primary', () => void send())));
};

const joinForm = (bridge: TeamHomeBridge) => {
  const link = input('paste an invite link', 'join');
  const join = async () => {
    if (link.value.trim()) {
      showNote(await bridge.acceptInvite(tokenOf(link.value)));
    }
  };
  submitOn(link, () => void join());
  return panel('Join a team', 'Paste the invite link you were sent.', el('div', { class: 'form-row' }, labelled('Invite link', link, true), button('Join team', 'secondary', () => void join())));
};

const signedOutPage = (bridge: TeamHomeBridge) =>
  panel('Work with a team', 'Sign in to create a team, invite people and share projects. Your local projects stay as they are.', el('div', { class: 'form-row' }, button('Sign in', 'primary', run(() => bridge.signIn()))));

const teamBody = (state: TeamHomeState, bridge: TeamHomeBridge) => {
  const detail = state.team;
  if (!detail) {
    return [];
  }
  const members = panel('Members', null, el('ul', { class: 'rows' }, ...detail.members.map((member) => memberRow(detail, member, bridge))));
  const canInvite = can(detail.role, OrgAction.Invite);
  const pending = panel('Pending invites', null, detail.invites.length ? el('ul', { class: 'rows' }, ...detail.invites.map((invite) => inviteRow(invite, bridge))) : el('p', { class: 'empty', text: 'No pending invites.' }));

  return [members, ...(canInvite ? [inviteForm(detail, bridge), pending] : [])];
};

export function teamPage(state: TeamHomeState, bridge: TeamHomeBridge): HTMLElement {
  const body = state.email ? [...teamBody(state, bridge), joinForm(bridge)] : [signedOutPage(bridge)];
  const head = el('div', { class: 'dash-head' }, el('div', {}, el('p', { class: 'kicker', text: 'feega desktop' }), el('h1', { class: 'display page-title', text: 'team' }), el('p', { class: 'lead', text: TEAM_LEAD })));

  return el('div', { class: 'dash team-page' }, head, noteLine(), ...body);
}
