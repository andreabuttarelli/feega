import type { ProjectPicture } from '../../../packages/home-ui/src/project-picture';

export enum PresenceKind {
  Local = 'local',
  Cloud = 'cloud',
  Sandbox = 'sandbox',
  Idle = 'idle'
}

export enum SandboxPhase {
  Running = 'running',
  Starting = 'starting',
  Paused = 'paused'
}

export type Presence =
  | { kind: PresenceKind.Local; who: string; avatar: string | null; device: string }
  | { kind: PresenceKind.Cloud; who: string; avatar: string | null }
  | { kind: PresenceKind.Sandbox; phase: SandboxPhase; viewers: number }
  | { kind: PresenceKind.Idle; who: string | null; avatar: string | null; at: string | null };

export enum CarryReady {
  Here = 'here',
  NeedsPro = 'needs_pro'
}

export type ProjectCard = {
  id: string;
  name: string;
  repo: string | null;
  branch: string | null;
  presence: Presence[];
  liveLinkId: string | null;
  at: string;
  ready?: CarryReady | null;
  picture?: ProjectPicture | null;
};
