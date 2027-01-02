import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { cleanRail, type ChatRail } from '../../../inspect/src/webview/chat-groups';
import { stamped, syncedOf, type SyncedRail } from '../../../inspect/src/webview/rail-sync';
import type { NamedSelection, ProjectFilterState } from '../../../inspect/src/webview/project-filter';
import type { DeskTabs } from '../../../inspect/src/webview/project-menu';
import { RAIL_DEFAULT_PX, railWidthFrom } from '../../../inspect/src/webview/rail-width';
import { type LastSession } from './last-session';
import { type Preferences } from './types';

const MAX_RECENTS = 12;

export type Recent = { dir: string; at: number };

export type Settings = LastSession & { agent: string | null; sessionSaved: boolean; recents: Recent[]; skipped: boolean; railOpen: boolean; railWidth: number; projectTabs: Record<string, DeskTabs>; preferences: Preferences; createdProject: boolean; inviteDismissed: boolean; projectFilter: ProjectFilterState; projectSelections: NamedSelection[]; chatRail: ChatRail | null; syncedRail: SyncedRail | null };

export const AUTO_PORT = 0;

const DEFAULT_PREFERENCES: Preferences = { editorPort: AUTO_PORT, reopenOnLaunch: true, automaticUpdates: true, cloud: false };

const EMPTY_FILTER: ProjectFilterState = { keys: [], folders: [], name: null };

const EMPTY: Settings = { agent: null, sessionSaved: false, recents: [], skipped: false, railOpen: false, railWidth: RAIL_DEFAULT_PX, projectTabs: {}, openDirs: [], activeDir: null, preferences: DEFAULT_PREFERENCES, createdProject: false, inviteDismissed: false, projectFilter: EMPTY_FILTER, projectSelections: [], chatRail: null, syncedRail: null };

const stringList = (value: unknown): string[] => (Array.isArray(value) ? [...new Set(value.filter((one): one is string => typeof one === 'string'))] : []);

const filterOf = (value: unknown): ProjectFilterState => {
  const raw = value && typeof value === 'object' ? value as Partial<ProjectFilterState> : {};

  return {
    keys: stringList(raw.keys),
    folders: stringList(raw.folders),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : null
  };
};

const selectionsOf = (value: unknown): NamedSelection[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') {
      return [];
    }
    const raw = entry as Partial<NamedSelection>;
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    if (!name) {
      return [];
    }

    return [{ name, folders: stringList(raw.folders) }];
  });
};

export const inviteWanted = (settings: Settings, email: string | null): boolean => settings.createdProject && !settings.inviteDismissed && email === null;

const asRecent = (entry: string | Recent): Recent => (typeof entry === 'string' ? { dir: entry, at: 0 } : entry);

export function settingsStore(userData: string) {
  const path = join(userData, 'settings.json');
  let current: Settings = EMPTY;
  let telemetryOff = false;

  try {
    const stored = JSON.parse(readFileSync(path, 'utf8'));
    const recents = (stored.recents ?? []).map(asRecent);
    telemetryOff = stored.preferences?.telemetry === false;
    const chatRail = stored.chatRail === undefined || stored.chatRail === null ? null : cleanRail(stored.chatRail);
    const savedSynced = stored.syncedRail === undefined || stored.syncedRail === null ? null : syncedOf(stored.syncedRail);
    const syncedRail = savedSynced ?? (chatRail ? stamped(null, chatRail, 0) : null);
    current = { ...EMPTY, ...stored, recents, projectTabs: stored.projectTabs && typeof stored.projectTabs === 'object' ? stored.projectTabs : {}, preferences: { ...DEFAULT_PREFERENCES, ...stored.preferences }, projectFilter: filterOf(stored.projectFilter), projectSelections: selectionsOf(stored.projectSelections), chatRail, syncedRail };
    current.railOpen = stored.railOpen === true;
    current.railWidth = railWidthFrom(stored.railWidth);
  } catch {
    current = EMPTY;
  }

  const save = (next: Settings) => {
    current = next;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(current, null, 2));
  };

  return {
    get: () => current,
    legacyTelemetryOff: () => telemetryOff,
    visit: (dir: string) => save({ ...current, recents: [{ dir, at: Date.now() }, ...current.recents.filter((r) => r.dir !== dir)].slice(0, MAX_RECENTS) }),
    forget: (dir: string) => save({ ...current, recents: current.recents.filter((r) => r.dir !== dir) }),
    chooseAgent: (agent: string) => save({ ...current, agent }),
    skip: () => save({ ...current, skipped: true }),
    unskip: () => save({ ...current, skipped: false }),
    created: () => save({ ...current, createdProject: true }),
    dismissInvite: () => save({ ...current, inviteDismissed: true }),
    remember: (openDirs: string[], activeDir: string | null) => {
      const open = new Set(openDirs);
      const projectTabs = Object.fromEntries(Object.entries(current.projectTabs).filter(([dir]) => open.has(dir)));
      save({ ...current, openDirs, activeDir, sessionSaved: true, projectTabs });
    },
    setTabs: (dir: string, tabs: DeskTabs | null) => {
      const projectTabs = { ...current.projectTabs };
      if (tabs) {
        projectTabs[dir] = tabs;
      } else {
        delete projectTabs[dir];
      }
      save({ ...current, projectTabs });
    },
    setRailOpen: (railOpen: boolean) => save({ ...current, railOpen }),
    setRailWidth: (railWidth: number) => save({ ...current, railWidth: railWidthFrom(railWidth) }),
    setProjectFilter: (projectFilter: ProjectFilterState) => save({ ...current, projectFilter: filterOf(projectFilter) }),
    setProjectSelections: (projectSelections: NamedSelection[]) => save({ ...current, projectSelections: selectionsOf(projectSelections) }),
    setChatRail: (chatRail: ChatRail) => save({ ...current, chatRail: cleanRail(chatRail) }),
    setSyncedRail: (syncedRail: SyncedRail) => save({ ...current, syncedRail }),
    setRail: (chatRail: ChatRail, syncedRail: SyncedRail) => save({ ...current, chatRail: cleanRail(chatRail), syncedRail }),
    prefer: (change: Partial<Preferences>) => save({ ...current, preferences: { ...current.preferences, ...change } })
  };
}
