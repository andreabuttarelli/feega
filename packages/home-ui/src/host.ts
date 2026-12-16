import type { Stack } from '../../../cli/lib/scaffold/stacks';
import type { Template } from '../../../cli/lib/scaffold/templates';

export enum HomeAction {
  OpenLocal = 'open-local',
  OpenInBrowser = 'open-in-browser',
  PushToGitHub = 'push-to-github'
}

export type HomeRow = { name: string; framework: string; dir: string | null; at: number; projectId: string | null; action: HomeAction; browserUrl: string | null; cloneUrl: string | null; lines: string[]; active: boolean };

export type NewProjectAsk = { parent: string; name: string; stack: Stack; template: Template };

export type MigrateAsk = { url: string; parent: string };

export enum MigrateState {
  Running = 'running',
  Done = 'done',
  Failed = 'failed'
}

export type MigrateProgress = { state: MigrateState; lines: string[]; reason: string };

export type HomeModel = { rows: HomeRow[]; documents: string };

export enum FolderEntry {
  Native = 'native',
  Typed = 'typed'
}

export type HomeHost = {
  titlebarInset: number;
  open: (dir: string) => Promise<void>;
  pickFolder: () => Promise<void>;
  pickParent: () => Promise<string | null>;
  create: (ask: NewProjectAsk) => Promise<void>;
  openInBrowser: (projectId: string) => Promise<void>;
  clone: (projectId: string) => Promise<void>;
  migrate: (ask: MigrateAsk) => Promise<void>;
};
