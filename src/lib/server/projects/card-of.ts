import { CarryReady, PresenceKind, SandboxPhase, type Presence, type ProjectCard } from '$lib/projects/card';
import { SandboxState } from '$lib/server/cloud-sandbox/states';
import type { PresenceLine, ProjectEntry } from './list';
import { Surface } from './store';

const PHASE_OF: Partial<Record<string, SandboxPhase>> = {
  [SandboxState.Creating]: SandboxPhase.Starting,
  [SandboxState.Installing]: SandboxPhase.Starting,
  [SandboxState.Starting]: SandboxPhase.Starting,
  [SandboxState.Running]: SandboxPhase.Running,
  [SandboxState.Warning]: SandboxPhase.Running,
  [SandboxState.Stopping]: SandboxPhase.Paused,
  [SandboxState.Stopped]: SandboxPhase.Paused
};

const lineOf = (line: PresenceLine): Presence =>
  line.surface === Surface.Local ? { kind: PresenceKind.Local, who: line.name, avatar: line.avatar, device: line.device ?? '' } : { kind: PresenceKind.Cloud, who: line.name, avatar: line.avatar };

function presenceOf(entry: ProjectEntry): Presence[] {
  const active: Presence[] = entry.presence.map(lineOf);
  const phase = entry.sandbox ? PHASE_OF[entry.sandbox] : undefined;
  if (phase) {
    active.push({ kind: PresenceKind.Sandbox, phase, viewers: entry.links.viewers });
  }
  if (active.length) {
    return active;
  }

  return [{ kind: PresenceKind.Idle, who: entry.lastEditedBy?.name ?? null, avatar: entry.lastEditedBy?.avatar ?? null, at: entry.lastEditedAt }];
}

export function cardOf(entry: ProjectEntry, ready: CarryReady = CarryReady.Here): ProjectCard {
  return {
    id: entry.id,
    name: entry.name,
    repo: entry.repo,
    branch: entry.branch,
    presence: presenceOf(entry),
    liveLinkId: entry.liveLinkId,
    at: entry.lastEditedAt ?? entry.lastOpenedAt,
    ready: entry.carryReadyAt ? ready : null
  };
}
