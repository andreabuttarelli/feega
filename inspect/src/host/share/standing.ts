import type { VisitorInfo } from '../../../../packages/share-protocol/src/frame';
import { canEdit, isGuest } from '../../../../packages/share-protocol/src/visitor';
import { Approver, ToHost, ToView } from '../../messages';
import { phoneMayHear, phoneMaySay } from '../phone/phone-standing';

export enum Place {
  Computer = 'computer',
  CloudMachine = 'cloud-machine'
}

export enum Standing {
  Owner = 'owner',
  Editor = 'editor',
  Viewer = 'viewer',
  Client = 'client',
  Guest = 'guest'
}

const BY_ROLE: Record<VisitorInfo['role'], Standing> = { editor: Standing.Editor, viewer: Standing.Viewer, client: Standing.Client };

const isGuestVisitor = (visitor: VisitorInfo): boolean => visitor.guest === true || isGuest(visitor.userId);

export function standingOf(visitor: VisitorInfo, place: Place): Standing {
  if (isGuestVisitor(visitor)) {
    return Standing.Guest;
  }

  if (visitor.role === 'editor' && place === Place.CloudMachine) {
    return Standing.Owner;
  }

  return BY_ROLE[visitor.role];
}

const APPROVER: Record<Standing, Approver> = {
  [Standing.Owner]: Approver.Self,
  [Standing.Editor]: Approver.Host,
  [Standing.Guest]: Approver.Host,
  [Standing.Viewer]: Approver.Nobody,
  [Standing.Client]: Approver.Nobody
};

export const approverOf = (standing: Standing): Approver => APPROVER[standing];

const OWNER_SAYS: ReadonlySet<string> = new Set([ToHost.PreviewRefresh, ToHost.CloudWork, ToHost.WelcomeStart, ToHost.WelcomeLater, ToHost.WelcomeFinish, ToHost.WelcomeClose, ToHost.AiStart, ToHost.AiAdopt, ToHost.AiSend, ToHost.AiOpen, ToHost.AiSwitch, ToHost.AiCancel, ToHost.AiList, ToHost.AiWake, ToHost.AiRename, ToHost.AiDelete, ToHost.RoutinesList, ToHost.RoutineEnable, ToHost.PickApp, ToHost.Server, ToHost.SaveKeys, ToHost.PlansList, ToHost.PlanStart, ToHost.PlanCode, ToHost.PlanCancel, ToHost.PlanLeave]);

const OWNER_HEARS: ReadonlySet<string> = new Set([ToView.CloudWork, ToView.Welcome, ToView.AiAgents, ToView.AgentDefs, ToView.AiChats, ToView.AiChat, ToView.AiState, ToView.AiEvent, ToView.AiChange, ToView.AiQueue, ToView.AiUpgrade, ToView.AiPolicy, ToView.AgentRuns, ToView.Subagents, ToView.MessageRefused, ToView.Proposals, ToView.Routines, ToView.Apps, ToView.KeysSaved, ToView.Plans]);

export const isWriter = (visitor: Pick<VisitorInfo, 'role'>): boolean => canEdit(visitor.role);

export const ownerMaySay = (kind: unknown): boolean => typeof kind === 'string' && (OWNER_SAYS.has(kind) || phoneMaySay(kind));

export const ownerMayHear = (kind: unknown): boolean => typeof kind === 'string' && (OWNER_HEARS.has(kind) || phoneMayHear(kind));
