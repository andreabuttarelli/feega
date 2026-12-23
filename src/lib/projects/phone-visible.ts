import { PresenceKind, SandboxPhase, type Presence, type ProjectCard } from './card';
import { CardAction, actionsOf } from './card-actions';

export const isLit = (presence: Presence): boolean => presence.kind !== PresenceKind.Idle && (presence.kind !== PresenceKind.Sandbox || presence.phase === SandboxPhase.Running);

export function shownOnPhone(project: ProjectCard): boolean {
  return actionsOf(project).primary !== CardAction.OpenDesktop || project.presence.some(isLit);
}
