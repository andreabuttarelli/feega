import type { Component } from 'svelte';
import Bot from '@lucide/svelte/icons/bot';
import GitBranch from '@lucide/svelte/icons/git-branch';
import GitFork from '@lucide/svelte/icons/git-fork';
import Terminal from '@lucide/svelte/icons/terminal';
import Users from '@lucide/svelte/icons/users';
import Workflow from '@lucide/svelte/icons/workflow';
import { ToHost, type HostMessage } from '../messages';
import { BackgroundKind, type BackgroundItem } from './background-agents';

export enum Destination {
  Chat = 'chat',
  Routines = 'routines'
}

export enum Placement {
  Chat = 'chat',
  Rail = 'rail'
}

export type KindRule = { label: string; noun: string; icon: Component<{ size?: number }>; open: Destination; stop: (item: BackgroundItem) => HostMessage | null };

const unstoppable = () => null;

export const BACKGROUND_KINDS: Record<BackgroundKind, KindRule> = {
  [BackgroundKind.Subagent]: { label: 'Subagent', noun: 'subagent', icon: Bot, open: Destination.Chat, stop: unstoppable },
  [BackgroundKind.Command]: { label: 'Command', noun: 'command', icon: Terminal, open: Destination.Chat, stop: unstoppable },
  [BackgroundKind.Run]: { label: 'Worktree run', noun: 'agent', icon: GitBranch, open: Destination.Chat, stop: (item) => ({ kind: ToHost.AgentRunReject, id: item.ref }) },
  [BackgroundKind.Delegate]: { label: 'Delegated agent', noun: 'agent', icon: GitFork, open: Destination.Chat, stop: (item) => ({ kind: ToHost.AiCancel, chat: item.ref }) },
  [BackgroundKind.Routine]: { label: 'Routine', noun: 'routine', icon: Workflow, open: Destination.Routines, stop: unstoppable },
  [BackgroundKind.Team]: { label: 'Team agent', noun: 'agent', icon: Users, open: Destination.Chat, stop: (item) => ({ kind: ToHost.AiCancel, chat: item.ref }) }
};

const GENERIC_NOUN = 'agent';

export const workingLine = (items: BackgroundItem[]): string => {
  const nouns = new Set(items.map((item) => BACKGROUND_KINDS[item.kind].noun));
  const noun = nouns.size === 1 ? [...nouns][0] : GENERIC_NOUN;

  return `${items.length} ${noun}${items.length === 1 ? '' : 's'} working`;
};
