import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { DeskTabs } from '../../../inspect/src/webview/project-menu';
import { type LastSession } from './last-session';
import { type Preferences } from './types';

const MAX_RECENTS = 12;

export type Recent = { dir: string; at: number };

export type Settings = LastSession & { agent: string | null; sessionSaved: boolean; recents: Recent[]; skipped: boolean; railOpen: boolean; projectTabs: Record<string, DeskTabs>; preferences: Preferences; createdProject: boolean; inviteDismissed: boolean };

export const AUTO_PORT = 0;

const DEFAULT_PREFERENCES: Preferences = { editorPort: AUTO_PORT, reopenOnLaunch: true, automaticUpdates: true, cloud: false };

const EMPTY: Settings = { agent: null, sessionSaved: false, recents: [], skipped: false, railOpen: false, projectTabs: {}, openDirs: [], activeDir: null, preferences: DEFAULT_PREFERENCES, createdProject: false, inviteDismissed: false };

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
    current = { ...EMPTY, ...stored, recents, projectTabs: stored.projectTabs && typeof stored.projectTabs === 'object' ? stored.projectTabs : {}, preferences: { ...DEFAULT_PREFERENCES, ...stored.preferences } };
    current.railOpen = stored.railOpen === true;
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
    prefer: (change: Partial<Preferences>) => save({ ...current, preferences: { ...current.preferences, ...change } })
  };
}
