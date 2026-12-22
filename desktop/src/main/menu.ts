import { Menu, type MenuItemConstructorOptions } from 'electron';
import { platformRow } from './platform';
import { TRACE_SHORTCUT } from './diagnostics';

export const WAKE_MENU_ID = 'wake-settings';

export type MenuActions = { showSettings: () => void; showWake: () => void; checkUpdates: () => void; toggleTrace: () => void; cloud: boolean; setCloud: (on: boolean) => void };

export function installMenu({ showSettings, showWake, checkUpdates, toggleTrace, cloud, setCloud }: MenuActions) {
  const settings: MenuItemConstructorOptions = { label: 'Settings…', accelerator: 'CmdOrCtrl+,', click: showSettings };
  const wake: MenuItemConstructorOptions = { id: WAKE_MENU_ID, label: 'Wake settings…', click: showWake };
  const updates: MenuItemConstructorOptions = { label: 'Check for Updates…', click: checkUpdates };
  const cloudItem: MenuItemConstructorOptions = { label: 'Feega Cloud (beta)', type: 'checkbox', checked: cloud, click: (item) => setCloud(item.checked) };
  const appMenu: MenuItemConstructorOptions = platformRow(process.platform).appMenu
    ? { label: 'Feega', submenu: [{ role: 'about' }, updates, { type: 'separator' }, settings, wake, cloudItem, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] }
    : { label: 'File', submenu: [settings, wake, cloudItem, updates, { type: 'separator' }, { role: 'quit' }] };
  const editMenu: MenuItemConstructorOptions = {
    label: 'Edit',
    submenu: [
      { role: 'cut' },
      { role: 'copy' },
      { role: 'paste' },
      { role: 'delete' },
      { type: 'separator' },
      { role: 'selectAll' }
    ]
  };
  const trace: MenuItemConstructorOptions = { label: 'Toggle trace', accelerator: TRACE_SHORTCUT, visible: false, click: toggleTrace };
  Menu.setApplicationMenu(Menu.buildFromTemplate([appMenu, editMenu, { role: 'windowMenu' }, { label: 'Diagnostics', visible: false, submenu: [trace] }]));
}
