import Folder from '@lucide/svelte/icons/folder';
import FolderOpen from '@lucide/svelte/icons/folder-open';
import { RowKind, type MenuRow } from '../menu-rows';
import type { HomeRecent } from './home-bridge';

type ActionRow = Extract<MenuRow, { kind: RowKind.Action }>;
type Ports = { open: (dir: string) => void; pickFolder: () => void };

const RECENTS_SHOWN = 6;

export function homeMenu(recents: HomeRecent[], ports: Ports): ActionRow[][] {
  const known = recents.filter((one) => one.exists).slice(0, RECENTS_SHOWN);
  const rows = known.map((one): ActionRow => ({ kind: RowKind.Action, id: `recent-${one.dir}`, label: one.name, icon: Folder, run: () => ports.open(one.dir) }));
  const folder: ActionRow = { kind: RowKind.Action, id: 'open-folder', label: 'open a folder', icon: FolderOpen, run: ports.pickFolder };

  return rows.length > 0 ? [rows, [folder]] : [[folder]];
}
