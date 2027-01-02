import { join } from 'node:path';
import { desktopAlerts, type Handle, type Note } from '../../../desktop/src/main/alerts';
import { desktopReport, fileNudgeRecords } from '../../../desktop/src/main/desktop-report';
import { dockBadge } from '../../../desktop/src/main/dock-badge';
import { editorSettings, editorSettingsPath } from '../../../desktop/src/main/editor-settings';
import { proposalAlerts } from '../../../desktop/src/main/proposal-alerts';
import type { settingsStore } from '../../../desktop/src/main/store';
import { Act, trayMenuOf, type Item, type TrayInput } from '../../../desktop/src/main/tray-model';
import type { Preferences } from '../../../desktop/src/main/types';
import { changeSettings, discardProposal, loadSettings, wakeView } from '../../../desktop/src/main/wake-data';
import type { Alert } from '../../../inspect/src/host/ai/agent-alert';
import type { ReportSummary } from '../../../inspect/src/host/report-nudge';
import { SignalKind } from '../../../inspect/src/host/signals/signal';
import { statusOf, type Change } from '../../../inspect/src/host/wake/settings';
import { controlOf, groupedSettings, SettingKey, type SettingValue } from '../../../inspect/src/settings';

const PORT_MIN = 1024;
const PORT_MAX = 65535;
const PORT_CUSTOM = 4100;
const AUTO_PORT = 0;

export enum Pane {
  Settings = 'settings',
  Wake = 'wake'
}

export type SystemOrder =
  | ({ do: 'notify'; id: string } & Note)
  | { do: 'unnotify'; id: string }
  | { do: 'badge'; count: number }
  | { do: 'tray'; items: TrayRow[] }
  | { do: 'pane'; pane: Pane; view: unknown }
  | { do: 'open-pane'; pane: Pane }
  | { do: 'menu'; cloud: boolean }
  | { do: 'reveal'; label: string }
  | { do: 'open-chat'; label: string; chat: string }
  | { do: 'push'; label: string; event: string; payload: unknown };

export type SystemHeard =
  | { say: 'focus'; focused: boolean }
  | { say: 'alert'; label: string; alert: Alert }
  | { say: 'alert-clear'; label: string; chat: string }
  | { say: 'report'; label: string; summary: ReportSummary }
  | { say: 'clicked'; id: string }
  | { say: 'tray'; key: string }
  | { say: 'pane'; pane: Pane }
  | { say: 'settings' }
  | { say: 'prefer'; change: Partial<Preferences> }
  | { say: 'editor-setting'; key: SettingKey; value: SettingValue }
  | { say: 'wake-change'; edit: Change };

export type TrayRow = { key: string; label: string | null; enabled: boolean; items: TrayRow[] };

export type SystemPorts = {
  data: string;
  store: ReturnType<typeof settingsStore>;
  send: (order: SystemOrder) => void;
  open: (dir: string) => void;
  switchTo: (label: string) => void;
  quit: () => void;
  reload: () => void;
  projects: () => { label: string; dir: string }[];
  current: () => string | null;
  shown: () => string | null;
  now: () => number;
};

const portOf = (port: number) => (port === AUTO_PORT ? AUTO_PORT : Math.min(PORT_MAX, Math.max(PORT_MIN, port || PORT_CUSTOM)));

export function systemService({ data, store, send, open, switchTo, quit, reload, projects, current, shown, now }: SystemPorts) {
  const editor = editorSettings(editorSettingsPath(data));
  const clicks = new Map<string, () => void>();
  const rows = new Map<string, Item>();
  let focused = false;
  let notified = 0;
  let wakeDir: string | null = null;

  const dirs = () => projects().map((project) => project.dir);
  const currentDir = () => projects().find((project) => project.label === current())?.dir ?? dirs()[0] ?? null;

  const notify = (note: Note, click: () => void): Handle => {
    const id = `note-${++notified}`;
    clicks.set(id, click);
    send({ do: 'notify', id, ...note });

    return {
      close: () => {
        clicks.delete(id);
        send({ do: 'unnotify', id });
      }
    };
  };

  const reveal = (label: string) => {
    switchTo(label);
    send({ do: 'reveal', label });
  };
  const dock = dockBadge((count) => send({ do: 'badge', count }));
  const alerts = desktopAlerts({
    focused: () => focused,
    active: current,
    reveal,
    openChat: (label, chat) => send({ do: 'open-chat', label, chat }),
    notify,
    badge: dock.permissions
  });
  const reports = desktopReport({
    records: fileNudgeRecords(join(data, 'report-nudge.json')),
    enabled: () => editor.get()[SettingKey.Notifications] === true && editor.get()[SettingKey.NotifyReport] === true,
    now: () => new Date(now()),
    rootOf: (label) => projects().find((project) => project.label === label)?.dir ?? null,
    badge: dock.report,
    notify: (text, label) => void notify({ text }, () => reveal(label))
  });
  const openProposal = (dir: string) => {
    open(dir);
    const label = projects().find((project) => project.dir === dir)?.label;
    label && reveal(label);
  };
  const announced = proposalAlerts({
    enabled: () => editor.get()[SettingKey.Notifications] === true,
    notify: (text, click) => void notify({ text }, click),
    open: openProposal
  });

  const settingsPane = () => {
    const values = editor.get();

    return {
      preferences: store.get().preferences,
      customPort: PORT_CUSTOM,
      groups: groupedSettings().map(({ group, rows: found }) => ({
        group,
        rows: found.map((row) => ({ key: row.key, label: row.label, hint: row.hint, control: controlOf(row), choices: row.choices ?? [], value: values[row.key] }))
      }))
    };
  };

  const wakePane = async () => {
    if (!wakeDir) {
      return null;
    }
    const settings = await loadSettings(wakeDir);

    return { settings, status: statusOf(settings, now()), kinds: Object.values(SignalKind), project: wakeDir };
  };

  const PANES: Record<Pane, () => unknown> = { [Pane.Settings]: settingsPane, [Pane.Wake]: wakePane };
  const show = async (pane: Pane) => send({ do: 'pane', pane, view: await PANES[pane]() });

  const openPane = (pane: Pane) => {
    if (pane === Pane.Wake) {
      wakeDir = currentDir();
    }

    return show(pane);
  };

  const rowsOf = (items: Item[], prefix: string): TrayRow[] =>
    items.map((item, index) => {
      const key = `${prefix}${index}`;
      rows.set(key, item);

      return { key, label: item.label ?? null, enabled: item.enabled !== false, items: item.items ? rowsOf(item.items, `${key}.`) : [] };
    });

  let drawn = '';
  const draw = (view: TrayInput) => {
    rows.clear();
    const items = rowsOf(trayMenuOf(view), '');
    const signature = JSON.stringify([items, [...rows.values()]]);
    if (signature !== drawn) {
      drawn = signature;
      send({ do: 'tray', items });
    }
  };

  const refresh = async () => draw(await wakeView(dirs(), now()));

  const pauseAll = (pause: NonNullable<Change['pause']>) => Promise.all(dirs().map((dir) => changeSettings(dir, { pause }, now())));

  const ACTS: Record<Act, (item: Item) => unknown> = {
    [Act.Open]: (item) => openProposal(item.dir!),
    [Act.Discard]: (item) => discardProposal(item.dir!, item.id!),
    [Act.Pause]: () => pauseAll('1h'),
    [Act.PauseDay]: () => pauseAll('tomorrow'),
    [Act.Resume]: () => pauseAll('resume'),
    [Act.Settings]: () => send({ do: 'open-pane', pane: Pane.Wake }),
    [Act.Quit]: () => quit()
  };

  const HEARD: { [Say in SystemHeard['say']]: (heard: Extract<SystemHeard, { say: Say }>) => unknown } = {
    focus: (heard) => (focused = heard.focused),
    alert: ({ label, alert }) => alerts.show(label, alert),
    'alert-clear': ({ label, chat }) => alerts.clear(label, chat),
    report: ({ label, summary }) => reports(label, summary),
    clicked: ({ id }) => clicks.get(id)?.(),
    tray: async ({ key }) => {
      const item = rows.get(key);
      if (item?.act) {
        await ACTS[item.act](item);
        await refresh();
      }
    },
    pane: ({ pane }) => openPane(pane),
    settings: () => {
      const label = shown();
      send(label ? { do: 'push', label, event: 'settings', payload: null } : { do: 'open-pane', pane: Pane.Settings });
    },
    prefer: ({ change }) => {
      store.prefer(change.editorPort === undefined ? change : { ...change, editorPort: portOf(change.editorPort) });
      send({ do: 'menu', cloud: store.get().preferences.cloud });

      return show(Pane.Settings);
    },
    'editor-setting': ({ key, value }) => {
      editor.set(key, value);
      if (key === SettingKey.Layout) {
        reload();
      }

      return show(Pane.Settings);
    },
    'wake-change': async ({ edit }) => {
      if (wakeDir) {
        await changeSettings(wakeDir, edit, now());
      }

      return show(Pane.Wake);
    }
  };

  return {
    hear: (heard: SystemHeard) => (HEARD[heard.say] as (one: SystemHeard) => unknown)(heard),
    hears: (say: string): boolean => say in HEARD,
    closed: (label: string) => {
      alerts.closed(label);
      dock.closed(label);
    },
    tick: async () => {
      await announced(dirs());
      await refresh();
    }
  };
}
