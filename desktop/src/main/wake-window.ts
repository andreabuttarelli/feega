import { BrowserWindow, ipcMain } from 'electron';
import { join } from 'node:path';
import { SignalKind } from '../../../inspect/src/host/signals/signal';
import { statusOf, type Change } from '../../../inspect/src/host/wake/settings';
import { changeSettings, loadSettings } from './wake-data';

export const WAKE_READ = 'wake:read';
export const WAKE_CHANGE = 'wake:change';

const SIZE = { width: 460, height: 640 };

export function wakeSettingsWindow(now: () => number) {
  let dir: string | null = null;
  let open: BrowserWindow | null = null;

  const view = async () => {
    const settings = await loadSettings(dir!);

    return { settings, status: statusOf(settings, now()), kinds: Object.values(SignalKind), project: dir };
  };

  ipcMain.handle(WAKE_READ, () => (dir ? view() : null));
  ipcMain.handle(WAKE_CHANGE, async (_event, edit: Change) => {
    if (dir) {
      await changeSettings(dir, edit, now());
    }

    return dir ? view() : null;
  });

  return (project: string) => {
    dir = project;
    if (open && !open.isDestroyed()) {
      open.show();
      open.focus();
      void open.webContents.executeJavaScript('window.dispatchEvent(new Event("wake-reload"))');

      return;
    }
    open = new BrowserWindow({ ...SIZE, title: 'Feega wake settings', webPreferences: { preload: join(__dirname, 'wake-preload.cjs'), contextIsolation: true, sandbox: true } });
    open.setMenuBarVisibility(false);
    void open.loadFile(join(__dirname, 'renderer', 'wake-settings.html'));
  };
}
