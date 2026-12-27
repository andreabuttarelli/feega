import type { DeskBridge } from './project-menu';

export const COPIED_MS = 1500;

type Shell = Pick<DeskBridge, 'shell' | 'foldersOnly'> | undefined;

export const showsPhoneMenu = (shell: Shell): boolean => shell?.shell === 'tauri';
