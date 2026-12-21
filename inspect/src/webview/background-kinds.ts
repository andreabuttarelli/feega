import type { Component } from 'svelte';
import Bot from '@lucide/svelte/icons/bot';
import GitBranch from '@lucide/svelte/icons/git-branch';
import Users from '@lucide/svelte/icons/users';
import Workflow from '@lucide/svelte/icons/workflow';
import { ToHost, type HostMessage } from '../messages';
import { BackgroundKind, type BackgroundItem } from './background-agents';

export enum Destination {
  Chat = 'chat',
  Routines = 'routines'
}

export enum Placement {
  Header = 'header',
  Rail = 'rail'
}

export type KindRule = { label: string; icon: Component<{ size?: number }>; open: Destination; stop: (item: BackgroundItem) => HostMessage | null };

const unstoppable = () => null;

export const BACKGROUND_KINDS: Record<BackgroundKind, KindRule> = {
  [BackgroundKind.Subagent]: { label: 'Subagent', icon: Bot, open: Destination.Chat, stop: unstoppable },
  [BackgroundKind.Run]: { label: 'Worktree run', icon: GitBranch, open: Destination.Chat, stop: (item) => ({ kind: ToHost.AgentRunReject, id: item.ref }) },
  [BackgroundKind.Routine]: { label: 'Routine', icon: Workflow, open: Destination.Routines, stop: unstoppable },
  [BackgroundKind.Team]: { label: 'Team agent', icon: Users, open: Destination.Chat, stop: (item) => ({ kind: ToHost.AiCancel, chat: item.ref }) }
};
