import { Menu, Tray, type MenuItemConstructorOptions, type NativeImage } from 'electron';
import { trayMenuOf, type Item, type TrayInput } from './tray-model';

const REFRESH_MS = 5000;
const TOOLTIP = 'Feega';

const templateOf = (items: Item[], act: (item: Item) => void): MenuItemConstructorOptions[] =>
  items.map((item) => {
    if (!item.label) {
      return { type: 'separator' as const };
    }

    return { label: item.label, enabled: item.enabled !== false, submenu: item.items ? templateOf(item.items, act) : undefined, click: item.act ? () => act(item) : undefined };
  });

export function wakeTray(host: { icon: NativeImage; view: () => Promise<TrayInput>; act: (item: Item) => void }) {
  const tray = new Tray(host.icon);
  tray.setToolTip(TOOLTIP);

  const refresh = async () => {
    tray.setContextMenu(Menu.buildFromTemplate(templateOf(trayMenuOf(await host.view()), host.act)));
  };

  void refresh();
  const timer = setInterval(() => void refresh(), REFRESH_MS);
  timer.unref();

  return { refresh, destroy: () => (clearInterval(timer), tray.destroy()) };
}
